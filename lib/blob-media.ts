import { randomUUID } from 'node:crypto'
import { BlobNotFoundError, del, head, list, put } from '@vercel/blob'
import { BLOB_MEDIA_PREFIX, isValidBlobVideoPathname } from '@/lib/media-rules'

/**
 * Vercel Blob persistence for the media library. The source catalog is stored
 * as immutable, uniquely named JSON objects in the same public store as the
 * uploaded videos. Overwriting one fixed catalog object was unreliable because
 * the public CDN can keep serving the previous bytes for a moment after a
 * write; a brand-new pathname is never stale, so readers list the prefix and
 * fetch the newest version. Only the server (with BLOB_READ_WRITE_TOKEN) can
 * write; playback uses public URLs with native Range support at the CDN.
 */

const BLOB_CATALOG_PREFIX = 'j4/catalog/'

export type BlobFileInfo = {
  pathname: string
  url: string
  size: number
  contentType: string
}

function catalogPathname(): string {
  // Fixed-width timestamp keeps newest-first ordering a plain string compare.
  return `${BLOB_CATALOG_PREFIX}${String(Date.now()).padStart(14, '0')}-${randomUUID().slice(0, 8)}.json`
}

async function listCatalogVersions(): Promise<{ pathname: string; url: string }[]> {
  const { blobs } = await list({ prefix: BLOB_CATALOG_PREFIX, limit: 1000 })
  return blobs
    .filter((blob) => blob.pathname.endsWith('.json'))
    .sort((a, b) => b.pathname.localeCompare(a.pathname))
}

export async function readBlobCatalogText(): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const [newest] = await listCatalogVersions()
    if (!newest) return null
    const response = await fetch(newest.url, { cache: 'no-store' })
    // A concurrent write may have pruned this version between listing and fetching.
    if (response.status === 404) continue
    if (!response.ok) throw new Error(`Blob catalog read failed with HTTP ${response.status}.`)
    return response.text()
  }
  return null
}

export async function writeBlobCatalogText(text: string): Promise<void> {
  const pathname = catalogPathname()
  await put(pathname, text, {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  })
  try {
    const versions = await listCatalogVersions()
    await Promise.all(
      versions
        .filter((version) => version.pathname !== pathname)
        .map((version) => del(version.url).catch(() => undefined)),
    )
  } catch (error) {
    console.error('[J4] Old catalog versions could not be pruned:', error instanceof Error ? error.message : error)
  }
}

export async function getBlobFile(pathname: string): Promise<BlobFileInfo | null> {
  try {
    const info = await head(pathname)
    return { pathname: info.pathname, url: info.url, size: info.size, contentType: info.contentType }
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null
    throw error
  }
}

export async function deleteBlobFile(pathname: string): Promise<boolean> {
  if (!isValidBlobVideoPathname(pathname)) return false
  try {
    await del(pathname)
    return true
  } catch (error) {
    console.error('[J4] Blob file could not be removed:', error instanceof Error ? error.message : error)
    return false
  }
}

/** Lists stored videos once so the admin view can report each file's size and existence. */
export async function listMediaBlobSizes(): Promise<Map<string, number>> {
  const sizes = new Map<string, number>()
  let cursor: string | undefined
  for (let page = 0; page < 20; page++) {
    const result = await list({ prefix: BLOB_MEDIA_PREFIX, limit: 1000, cursor })
    for (const blob of result.blobs) sizes.set(blob.pathname, blob.size)
    if (!result.hasMore || !result.cursor) break
    cursor = result.cursor
  }
  return sizes
}
