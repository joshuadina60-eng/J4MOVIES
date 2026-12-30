import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { clientIp } from '@/lib/api'
import { allowedHosts, inputFor, mediaRoot } from '@/lib/catalog'
import { limits } from '@/lib/config'
import { extensionOf, sanitizeFilename, validateRemoteVideoUrl, videoContentType } from '@/lib/media-rules'
import { rateLimit } from '@/lib/rate-limit'
import { resolveSource } from '@/lib/sources'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store' }
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: noStore })

const querySchema = z.object({
  id: z.coerce.number().int().min(1).max(999_999_999_999),
  type: z.enum(['movie', 'tv']).default('movie'),
  season: z.coerce.number().int().min(1).max(200).optional(),
  episode: z.coerce.number().int().min(1).max(5000).optional(),
})

function attachmentHeaders(filename: string, contentType: string, length: number): Headers {
  const asciiName = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  const headers = new Headers({
    'Content-Type': contentType,
    'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  if (length > 0) headers.set('Content-Length', String(length))
  return headers
}

/**
 * Saves the registered authorised file for a title as an attachment. Used on
 * hosts without FFmpeg (where the watermarked transcode pipeline is
 * unavailable) and always resolves through the same source priority chain:
 * primary authorised source first, administrator upload second. Only files the
 * catalogue has registered are served — Blob files, files on an allow-listed
 * HTTPS host, or local `/media` uploads on a Node server.
 */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) return fail('Invalid content id or episode.', 400)
  const { id, type, season, episode } = parsed.data
  if (type === 'tv' && (!season || !episode)) return fail('TV downloads need a season and episode number.', 400)

  const limit = rateLimit(`download-file:${clientIp(request)}`, 30, 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many download requests. Please wait a moment.' },
      { status: 429, headers: { ...noStore, 'Retry-After': String(limit.retryAfterSeconds) } },
    )
  }

  const resolved = await resolveSource(id, type, season, episode)
  if (!resolved) {
    return fail('No authorised downloadable file is registered for this title or episode.', 404)
  }
  const { source } = resolved
  const maxBytes = limits.maxDownloadBytes()

  if (source.blob) {
    const blob = source.blob
    if (blob.bytes && blob.bytes > maxBytes) {
      return fail('This title exceeds the configured download size limit.', 413)
    }
    let upstream: Response
    try {
      upstream = await fetch(blob.url, { cache: 'no-store', signal: request.signal })
    } catch {
      return fail('The authorised file storage could not be reached. Please try again.', 502)
    }
    if (!upstream.ok || !upstream.body) {
      return fail('The authorised file could not be retrieved. Please try again.', 502)
    }
    const declared = Number(upstream.headers.get('content-length') || 0)
    if (Number.isFinite(declared) && declared > maxBytes) {
      await upstream.body.cancel().catch(() => {})
      return fail('This title exceeds the configured download size limit.', 413)
    }
    const extension = extensionOf(blob.pathname || new URL(blob.url).pathname) || '.mp4'
    const filename = `${sanitizeFilename(source.title)} (${source.year})${extension}`
    const length = Number.isFinite(declared) && declared > 0 ? declared : (blob.bytes ?? 0)
    const headers = attachmentHeaders(filename, upstream.headers.get('content-type') || 'video/mp4', length)
    return new Response(upstream.body, { status: 200, headers })
  }

  if (source.src.startsWith('/media/')) {
    try {
      const [root, file] = await Promise.all([realpath(mediaRoot()).catch(() => mediaRoot()), realpath(inputFor(source.src))])
      if (!file.startsWith(root + path.sep)) return fail('Invalid media path.', 400)
      const info = await stat(file)
      if (!info.isFile()) return fail('The authorised file is missing.', 404)
      if (info.size > maxBytes) return fail('This title exceeds the configured download size limit.', 413)
      const extension = extensionOf(file) || '.mp4'
      const filename = `${sanitizeFilename(source.title)} (${source.year})${extension}`
      const headers = attachmentHeaders(filename, videoContentType(file), info.size)
      const stream = Readable.toWeb(createReadStream(file)) as ReadableStream
      return new Response(stream, { status: 200, headers })
    } catch {
      return fail('The authorised file is missing.', 404)
    }
  }

  const url = validateRemoteVideoUrl(source.src, allowedHosts())
  if (!url) return fail('The registered remote source is not allowed.', 403)

  let upstream: Response
  try {
    upstream = await fetch(url, {
      redirect: 'error',
      cache: 'no-store',
      signal: request.signal,
      headers: { Accept: 'video/*,application/octet-stream;q=0.5' },
    })
  } catch {
    return fail('The authorised source could not be reached. Please try again.', 502)
  }
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel().catch(() => {})
    return fail('The authorised source could not be reached. Please try again.', 502)
  }
  const upstreamType = (upstream.headers.get('content-type') || '').toLowerCase()
  if (upstreamType.includes('text/html') || upstreamType.includes('application/json')) {
    await upstream.body.cancel().catch(() => {})
    return fail('The authorised source did not return a video file.', 502)
  }
  const declared = Number(upstream.headers.get('content-length') || 0)
  if (Number.isFinite(declared) && declared > maxBytes) {
    await upstream.body.cancel().catch(() => {})
    return fail('This title exceeds the configured download size limit.', 413)
  }
  const extension = extensionOf(url.pathname) || '.mp4'
  const filename = `${sanitizeFilename(source.title)} (${source.year})${extension}`
  const headers = attachmentHeaders(
    filename,
    upstreamType.startsWith('video/') ? upstreamType.split(';')[0] : videoContentType(url.pathname),
    Number.isFinite(declared) && declared > 0 ? declared : 0,
  )
  return new Response(upstream.body, { status: 200, headers })
}
