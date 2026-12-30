import { createWriteStream } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const json = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
const extensions = new Set(['.mp4', '.m4v', '.webm', '.mov'])

function authorised(request: NextRequest) {
  const secret = process.env.J4_ADMIN_UPLOAD_TOKEN || ''
  const supplied = request.headers.get('authorization') || ''
  const expected = `Bearer ${secret}`
  if (!secret || supplied.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
}

export async function POST(request: NextRequest) {
  if (!authorised(request)) return json('Admin upload is not authorised. Configure J4_ADMIN_UPLOAD_TOKEN on your server.', 401)
  const params = request.nextUrl.searchParams
  const id = params.get('movie') || ''
  const mediaType = params.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(params.get('season'))
  const episode = Number(params.get('episode'))
  if (mediaType === 'tv' && (!Number.isSafeInteger(season) || season < 1 || !Number.isSafeInteger(episode) || episode < 1)) return json('TV sources require a valid season and episode number.', 400)
  const catalogKey = mediaType === 'tv' ? `tv:${id}:${season}:${episode}` : id
  const mode = params.get('mode') || 'upload'
  if (params.get('rightsConfirmed') !== 'true') return json('Explicit rights confirmation is required.', 400)
  if (mode === 'link') {
    const title = (params.get('title') || '').trim()
    const year = Number(params.get('year'))
    const rights = (params.get('rights') || '').trim()
    const rawUrl = params.get('url') || ''
    let url: URL
    try { url = new URL(rawUrl) } catch { return json('Enter a valid direct video-file URL.', 400) }
    const allowed = (process.env.DOWNLOAD_ALLOWED_HOSTS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean)
    if (!/^\d{1,12}$/.test(id) || !title || title.length > 180 || !Number.isInteger(year) || year < 1888 || year > 2200 || !rights || rights.length > 500) return json('Provide a numeric movie ID, title, valid year and rights details.', 400)
    if (rawUrl.length > 2048 || url.protocol !== 'https:' || url.username || url.password || !allowed.includes(url.hostname.toLowerCase()) || !extensions.has(path.extname(url.pathname).toLowerCase()) || url.hash) return json('Only HTTPS direct video files on configured DOWNLOAD_ALLOWED_HOSTS are accepted.', 400)
    const root = process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public', 'media')
    const catalogPath = process.env.J4_CATALOG_PATH || path.join(process.cwd(), 'content', 'catalog.json')
    try {
      let catalog: Record<string, unknown>
      try { catalog = JSON.parse(await readFile(catalogPath, 'utf8')) as Record<string, unknown> }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || catalogPath === path.join(process.cwd(), 'content', 'catalog.json')) throw error
        catalog = JSON.parse(await readFile(path.join(process.cwd(), 'content', 'catalog.json'), 'utf8')) as Record<string, unknown>
      }
      await mkdir(root, { recursive: true })
      await mkdir(path.dirname(catalogPath), { recursive: true })
      catalog[catalogKey] = { title, year, rights, src: url.toString() }
      const nextPath = `${catalogPath}.${randomUUID()}.tmp`
      await writeFile(nextPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8')
      await rename(nextPath, catalogPath)
      return NextResponse.json({ ok: true, content: catalogKey, title, source: 'approved-direct-file' }, { headers: { 'Cache-Control': 'no-store' } })
    } catch (error) {
      console.error('J4 admin direct-file registration failed:', error)
      return json('Could not save the authorised source to the server catalogue.', 500)
    }
  }
  if (mode !== 'upload') return json('Unknown admin upload mode.', 400)
  const title = (params.get('title') || '').trim()
  const year = Number(params.get('year'))
  const rights = (params.get('rights') || '').trim()
  const filename = (params.get('filename') || 'movie.mp4').split(/[\\/]/).pop() || 'movie.mp4'
  const ext = path.extname(filename).toLowerCase()
  if (!/^\d{1,12}$/.test(id) || !title || title.length > 180 || !Number.isInteger(year) || year < 1888 || year > 2200 || !rights || rights.length > 500 || !extensions.has(ext)) {
    return json('Provide a numeric movie ID, title, valid year, rights confirmation, and MP4/M4V/WebM/MOV file.', 400)
  }
  const contentType = request.headers.get('content-type') || ''
  if (!contentType.toLowerCase().startsWith('video/') && contentType !== 'application/octet-stream') return json('Send the raw video file as the request body.', 415)
  if (!request.body) return json('No movie file was received.', 400)

  const root = process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public', 'media')
  await mkdir(root, { recursive: true })
  const safeId = id
  const storedName = `${safeId}-${randomUUID()}${ext}`
  const finalPath = path.join(root, storedName)
  const tempPath = `${finalPath}.uploading`
  const maxBytes = Number(process.env.J4_MAX_UPLOAD_BYTES || 21474836480)
  const declared = Number(request.headers.get('content-length') || 0)
  if (declared > maxBytes) return json('Movie file exceeds the configured upload limit.', 413)
  let received = 0
  const source = Readable.fromWeb(request.body as import('node:stream/web').ReadableStream)
  source.on('data', (chunk: Buffer) => { received += chunk.length; if (received > maxBytes) source.destroy(new Error('UPLOAD_LIMIT')) })
  try {
    await pipeline(source, createWriteStream(tempPath, { flags: 'wx' }))
    if (!received) throw new Error('EMPTY_UPLOAD')
    await rename(tempPath, finalPath)
    const catalogPath = process.env.J4_CATALOG_PATH || path.join(process.cwd(), 'content', 'catalog.json')
    let catalog: Record<string, unknown>
    try {
      catalog = JSON.parse(await readFile(catalogPath, 'utf8')) as Record<string, unknown>
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || catalogPath === path.join(process.cwd(), 'content', 'catalog.json')) throw error
      catalog = JSON.parse(await readFile(path.join(process.cwd(), 'content', 'catalog.json'), 'utf8')) as Record<string, unknown>
    }
    await mkdir(path.dirname(catalogPath), { recursive: true })
    catalog[catalogKey] = { title, year, rights, src: `/media/${storedName}` }
    const nextPath = `${catalogPath}.${randomUUID()}.tmp`
    await writeFile(nextPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8')
    await rename(nextPath, catalogPath)
    return NextResponse.json({ ok: true, content: catalogKey, title, bytes: received }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {})
    await rm(finalPath, { force: true }).catch(() => {})
    const message = (error as Error).message
    if (message === 'UPLOAD_LIMIT') return json('Movie file exceeds the configured upload limit.', 413)
    if (message === 'EMPTY_UPLOAD') return json('The uploaded movie file is empty.', 400)
    console.error('J4 admin movie upload failed:', error)
    return json('Upload failed. Check that the server disk is writable and persistent.', 500)
  }
}
