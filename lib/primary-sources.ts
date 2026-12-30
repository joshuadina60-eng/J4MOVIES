import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  isValidCatalogKey,
  parseAllowedHosts,
  validatePrimaryEntry,
  type CatalogSource,
} from '@/lib/media-rules'

/**
 * Primary media-source registry.
 *
 * The primary playback system is configured by the site operator — never by
 * the admin upload form — through an authorised source manifest:
 *
 *   - `J4_PRIMARY_SOURCES_URL`   HTTPS JSON manifest (takes precedence), or
 *   - `content/primary-sources.json` (or `J4_PRIMARY_SOURCES_PATH`).
 *
 * The manifest maps catalogue keys ("697843", "tv:1396:1:1") to an authorised
 * video file — either a direct HTTPS file on a host listed in
 * DOWNLOAD_ALLOWED_HOSTS or a file bundled under `public/media/`
 * (`/media/<file>`) — with optional subtitle tracks. Admin uploads are a
 * separate, secondary registry consulted only when this manifest has no entry
 * for a title.
 */

const LOCAL_TTL_MS = 30_000
const REMOTE_TTL_MS = 5 * 60_000
const MAX_MANIFEST_CHARS = 2_000_000

type CacheEntry = { at: number; entries: Record<string, CatalogSource> }

type CacheStore = {
  j4PrimaryRemote?: { url: string; cache: CacheEntry } | null
  j4PrimaryLocal?: { file: string; cache: CacheEntry } | null
}

const store = globalThis as unknown as CacheStore

export function primarySourcesPath(): string {
  return path.resolve(
    /* turbopackIgnore: true */ process.env.J4_PRIMARY_SOURCES_PATH ||
      path.join(process.cwd(), 'content', 'primary-sources.json'),
  )
}

/** Only a plain HTTPS URL is accepted for the remote manifest. */
export function primarySourcesUrl(): string | null {
  const raw = (process.env.J4_PRIMARY_SOURCES_URL || '').trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null
    return url.toString()
  } catch {
    return null
  }
}

export function parsePrimaryManifest(text: string, allowedHosts: readonly string[]): Record<string, CatalogSource> {
  const parsed = JSON.parse(text) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Primary source manifest must be a JSON object keyed by catalogue key.')
  }
  const record = parsed as Record<string, unknown>
  const source = record.sources && typeof record.sources === 'object' && !Array.isArray(record.sources)
    ? (record.sources as Record<string, unknown>)
    : record
  const entries: Record<string, CatalogSource> = {}
  for (const [key, value] of Object.entries(source)) {
    if (!isValidCatalogKey(key)) continue
    const entry = validatePrimaryEntry(value, allowedHosts)
    if (entry) entries[key] = entry
  }
  return entries
}

async function readLocalManifest(file: string): Promise<Record<string, CatalogSource> | null> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  return parsePrimaryManifest(text, parseAllowedHosts(process.env.DOWNLOAD_ALLOWED_HOSTS))
}

async function getLocalPrimary(): Promise<Record<string, CatalogSource>> {
  const file = primarySourcesPath()
  const cached = store.j4PrimaryLocal
  if (cached && cached.file === file && Date.now() - cached.cache.at < LOCAL_TTL_MS) return cached.cache.entries
  try {
    const entries = (await readLocalManifest(file)) ?? {}
    store.j4PrimaryLocal = { file, cache: { at: Date.now(), entries } }
    return entries
  } catch (error) {
    console.error('[J4] Primary source manifest could not be read:', error instanceof Error ? error.message : error)
    return cached?.file === file ? cached.cache.entries : {}
  }
}

async function getRemotePrimary(url: string): Promise<Record<string, CatalogSource> | null> {
  const cached = store.j4PrimaryRemote
  if (cached && cached.url === url && Date.now() - cached.cache.at < REMOTE_TTL_MS) return cached.cache.entries
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const text = (await response.text()).slice(0, MAX_MANIFEST_CHARS)
    const entries = parsePrimaryManifest(text, parseAllowedHosts(process.env.DOWNLOAD_ALLOWED_HOSTS))
    store.j4PrimaryRemote = { url, cache: { at: Date.now(), entries } }
    return entries
  } catch (error) {
    console.error('[J4] Remote primary source manifest unavailable:', error instanceof Error ? error.message : error)
    // Keep serving the last known manifest rather than taking playback down with it.
    return cached?.url === url ? cached.cache.entries : null
  }
}

export async function getPrimarySources(): Promise<Record<string, CatalogSource>> {
  const local = await getLocalPrimary()
  const url = primarySourcesUrl()
  if (!url) return local
  const remote = await getRemotePrimary(url)
  return remote ? { ...local, ...remote } : local
}

/** True when any primary source is configured and valid. */
export async function hasPrimarySources(): Promise<boolean> {
  return Object.keys(await getPrimarySources()).length > 0
}
