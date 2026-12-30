import { readCatalog, type CatalogSource } from '@/lib/catalog'
import { catalogKeyFor, pickSource, type SourceOrigin } from '@/lib/media-rules'
import { getPrimarySources } from '@/lib/primary-sources'

/**
 * Single resolution point for playback and downloads.
 *
 * Priority is always: configured primary (authorised) source → administrator
 * upload → nothing. Uploads never replace or shadow a primary entry, and a
 * failure in either registry degrades to the other instead of breaking
 * customer playback.
 */

export type ResolvedSource = {
  key: string
  source: CatalogSource
  origin: SourceOrigin
}

async function safePrimary(): Promise<Record<string, CatalogSource> | null> {
  try {
    return await getPrimarySources()
  } catch (error) {
    console.error('[J4] Primary sources unavailable:', error instanceof Error ? error.message : error)
    return null
  }
}

async function safeUploads(): Promise<Record<string, CatalogSource> | null> {
  try {
    return await readCatalog()
  } catch (error) {
    console.error('[J4] Admin upload catalog unavailable:', error instanceof Error ? error.message : error)
    return null
  }
}

export async function resolveSource(
  id: number,
  mediaType: 'movie' | 'tv' = 'movie',
  season?: number,
  episode?: number,
): Promise<ResolvedSource | null> {
  const key = catalogKeyFor(id, mediaType, season, episode)
  if (!key) return null
  const [primary, uploads] = await Promise.all([safePrimary(), safeUploads()])
  const picked = pickSource(primary, uploads, key)
  return picked ? { key, source: picked.source, origin: picked.origin } : null
}

/** Admin-side view: tells operators whether a catalogue key is primary-managed or an admin upload. */
export async function sourceOriginOf(key: string): Promise<SourceOrigin | null> {
  const primary = await safePrimary()
  if (primary && Object.prototype.hasOwnProperty.call(primary, key)) return 'primary'
  const uploads = await safeUploads()
  if (uploads && Object.prototype.hasOwnProperty.call(uploads, key)) return 'upload'
  return null
}
