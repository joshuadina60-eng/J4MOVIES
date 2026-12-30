import { randomUUID } from 'node:crypto'
import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  deleteBlobFile,
  listMediaBlobSizes,
  readBlobCatalogText,
  writeBlobCatalogText,
} from '@/lib/blob-media'
import { useBlobStorage } from '@/lib/config'
import {
  CUSTOM_MOVIE_ID_BASE,
  isValidCatalogKey,
  parseAllowedHosts,
  safeMediaRelativePath,
  validateCatalogEntry,
  type CatalogSource,
} from '@/lib/media-rules'

export type { CatalogSource } from '@/lib/media-rules'

/**
 * Secondary administrator-upload registry.
 *
 * This store holds the files administrators upload through the admin panel —
 * titles that are missing from the configured primary source manifest (see
 * lib/primary-sources.ts). It is NEVER the primary playback source: customer
 * playback and downloads resolve through lib/sources.ts, which always checks
 * the primary registry first. Entries are rights-cleared direct video files:
 * public Vercel Blob files, `/media/<file>` on a Node disk, or an HTTPS file
 * on a host listed in DOWNLOAD_ALLOWED_HOSTS. The registry is a JSON object
 * kept in Blob storage when available, otherwise a JSON file for a single-node
 * deploy.
 */

export function mediaRoot(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public', 'media'))
}

export function catalogPath(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.J4_CATALOG_PATH || path.join(process.cwd(), 'content', 'catalog.json'))
}

export function allowedHosts(): string[] {
  return parseAllowedHosts(process.env.DOWNLOAD_ALLOWED_HOSTS)
}

async function readCatalogText(): Promise<string | null> {
  if (useBlobStorage()) return readBlobCatalogText()
  try {
    return await readFile(catalogPath(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function readCatalog(): Promise<Record<string, CatalogSource>> {
  const raw = await readCatalogText()
  if (raw === null) return {}
  const parsed = JSON.parse(raw) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Catalog file is not a JSON object.')
  }
  const hosts = allowedHosts()
  const catalog: Record<string, CatalogSource> = {}
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!isValidCatalogKey(key)) continue
    const entry = validateCatalogEntry(value, hosts)
    if (entry) catalog[key] = entry
  }
  return catalog
}

async function writeCatalog(catalog: Record<string, CatalogSource>): Promise<void> {
  const text = `${JSON.stringify(catalog, null, 2)}\n`
  if (useBlobStorage()) {
    await writeBlobCatalogText(text)
    return
  }
  const target = catalogPath()
  await mkdir(path.dirname(target), { recursive: true })
  const temporary = `${target}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, target)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

const lockStore = globalThis as unknown as { j4CatalogLock?: Promise<unknown> }

/** Serialises read-modify-write cycles inside this server process. */
function withCatalogLock<T>(task: () => Promise<T>): Promise<T> {
  const previous = lockStore.j4CatalogLock ?? Promise.resolve()
  const run = previous.then(task, task)
  lockStore.j4CatalogLock = run.catch(() => undefined)
  return run
}

// Customer playback and downloads must never read this registry directly —
// they resolve through lib/sources.ts, which checks the primary registry first.

/** Resolve a configured /media path and ensure it stays inside the media root. */
export function inputFor(src: string): string {
  const relative = safeMediaRelativePath(src)
  if (!relative) throw new Error('Invalid local media path')
  const root = mediaRoot()
  const file = path.resolve(/* turbopackIgnore: true */ root, relative)
  if (!file.startsWith(root + path.sep)) throw new Error('Invalid local media path')
  return file
}

/** Deletes a registered /media file only after confirming it stays inside the media root. */
async function deleteLocalMedia(src: string): Promise<boolean> {
  if (!src.startsWith('/media/')) return false
  try {
    const root = await realpath(mediaRoot()).catch(() => mediaRoot())
    const file = await realpath(inputFor(src))
    if (!file.startsWith(root + path.sep)) return false
    await rm(file, { force: true })
    return true
  } catch (error) {
    console.error('[J4] Registered file could not be removed:', error instanceof Error ? error.message : error)
    return false
  }
}

async function deleteStoredFile(source: CatalogSource): Promise<boolean> {
  if (source.blob) return deleteBlobFile(source.blob.pathname)
  return deleteLocalMedia(source.src)
}

/** True when another catalog entry still points at the same stored file. */
function isFileShared(catalog: Record<string, CatalogSource>, source: CatalogSource): boolean {
  return Object.values(catalog).some((entry) =>
    source.blob ? entry.blob?.pathname === source.blob.pathname : entry.src === source.src,
  )
}

export async function upsertSource(key: string, source: CatalogSource): Promise<void> {
  if (!isValidCatalogKey(key)) throw new Error('Invalid catalog key')
  await withCatalogLock(async () => {
    const catalog = await readCatalog()
    const previous = catalog[key]
    catalog[key] = source
    await writeCatalog(catalog)
    // Replacing an uploaded source with a different file leaves the old file orphaned otherwise.
    if (previous && previous.src !== source.src && !isFileShared(catalog, previous)) {
      await deleteStoredFile(previous)
    }
  })
}

/**
 * Registers an administrator-uploaded movie that has no TMDB entry under the
 * next reserved custom catalogue id (CUSTOM_MOVIE_ID_BASE + n).
 */
export async function upsertNextCustomSource(
  build: (id: number) => CatalogSource,
): Promise<{ key: string; source: CatalogSource }> {
  return withCatalogLock(async () => {
    const catalog = await readCatalog()
    let next = CUSTOM_MOVIE_ID_BASE
    for (const key of Object.keys(catalog)) {
      const id = Number(key)
      if (isValidCatalogKey(key) && Number.isSafeInteger(id) && id >= CUSTOM_MOVIE_ID_BASE) {
        next = Math.max(next, id + 1)
      }
    }
    const source = build(next)
    catalog[String(next)] = source
    await writeCatalog(catalog)
    return { key: String(next), source }
  })
}

/** Applies an atomic read-modify-write patch to a registered upload. */
export async function patchSource(
  key: string,
  patch: (source: CatalogSource) => CatalogSource,
): Promise<CatalogSource | null> {
  if (!isValidCatalogKey(key)) return null
  return withCatalogLock(async () => {
    const catalog = await readCatalog()
    const existing = catalog[key]
    if (!existing) return null
    const updated = patch(existing)
    catalog[key] = updated
    await writeCatalog(catalog)
    return updated
  })
}

export async function removeSource(key: string): Promise<{ removed: boolean; fileDeleted: boolean }> {
  if (!isValidCatalogKey(key)) return { removed: false, fileDeleted: false }
  return withCatalogLock(async () => {
    const catalog = await readCatalog()
    const existing = catalog[key]
    if (!existing) return { removed: false, fileDeleted: false }
    delete catalog[key]
    await writeCatalog(catalog)
    const fileDeleted = isFileShared(catalog, existing) ? false : await deleteStoredFile(existing)
    return { removed: true, fileDeleted }
  })
}

export type AdminSourceSummary = {
  key: string
  title: string
  year: number
  rights: string
  src: string
  kind: 'local' | 'blob' | 'remote'
  file: string | null
  bytes: number | null
  exists: boolean
  subtitles: number
}

export async function listSources(): Promise<AdminSourceSummary[]> {
  const catalog = await readCatalog()
  const blobSizes = useBlobStorage()
    ? await listMediaBlobSizes().catch(() => null)
    : null
  const entries = await Promise.all(
    Object.entries(catalog).map(async ([key, source]): Promise<AdminSourceSummary> => {
      const base = {
        key,
        title: source.title,
        year: source.year,
        rights: source.rights,
        src: source.src,
        subtitles: source.subtitles?.length ?? 0,
      }
      if (source.blob) {
        const listed = blobSizes ? blobSizes.get(source.blob.pathname) : undefined
        return {
          ...base,
          kind: 'blob',
          file: source.blob.pathname,
          bytes: listed ?? source.blob.bytes ?? null,
          // Without a listing (storage unreachable) trust the catalog record rather than flag a false alarm.
          exists: blobSizes ? listed !== undefined : true,
        }
      }
      if (!source.src.startsWith('/media/')) {
        let host = ''
        try {
          host = new URL(source.src).hostname
        } catch {
          host = ''
        }
        return { ...base, kind: 'remote', file: host || null, bytes: null, exists: true }
      }
      const file = safeMediaRelativePath(source.src)?.split('/').pop() ?? null
      try {
        const info = await stat(inputFor(source.src))
        return { ...base, kind: 'local', file, bytes: info.isFile() ? info.size : null, exists: info.isFile() }
      } catch {
        return { ...base, kind: 'local', file, bytes: null, exists: false }
      }
    }),
  )
  return entries.sort((a, b) => a.title.localeCompare(b.title) || a.key.localeCompare(b.key))
}
