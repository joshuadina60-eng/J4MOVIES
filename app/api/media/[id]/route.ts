import { createReadStream } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { Readable } from 'node:stream'
import { allowedHosts, inputFor, mediaRoot } from '@/lib/catalog'
import {
  ByteRangeError,
  extensionOf,
  parseByteRange,
  safeMediaRelativePath,
  srtToVtt,
  validateSubtitleTrack,
  videoContentType,
  type CatalogSource,
} from '@/lib/media-rules'
import { resolveSource } from '@/lib/sources'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

const streamHeaders: Record<string, string> = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Accept-Ranges': 'bytes',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

function fail(message: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store', ...extra } })
}

function subtitleHeaders(): Record<string, string> {
  return {
    'Content-Type': 'text/vtt; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  }
}

async function mediaRootReal(): Promise<string> {
  return realpath(mediaRoot()).catch(() => mediaRoot())
}

async function serveLocalVideo(file: string, request: NextRequest, headOnly: boolean): Promise<Response> {
  const info = await stat(file)
  if (!info.isFile()) return fail('The media file is missing.', 404)

  let range: { start: number; end: number } | null
  try {
    range = parseByteRange(request.headers.get('range'), info.size)
  } catch (error) {
    if (error instanceof ByteRangeError) {
      return fail('Requested range is not satisfiable.', 416, { 'Content-Range': `bytes */${info.size}` })
    }
    return fail('Invalid byte range.', 416)
  }

  const start = range?.start ?? 0
  const end = range?.end ?? info.size - 1
  const headers = new Headers({
    ...streamHeaders,
    'Content-Type': videoContentType(file),
    'Content-Length': String(end - start + 1),
    'Last-Modified': info.mtime.toUTCString(),
  })
  if (range) headers.set('Content-Range', `bytes ${start}-${end}/${info.size}`)

  if (headOnly) return new Response(null, { status: range ? 206 : 200, headers })
  const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream
  return new Response(stream, { status: range ? 206 : 200, headers })
}

async function serveRemoteVideo(source: CatalogSource, request: NextRequest, headOnly: boolean): Promise<Response> {
  let url: URL
  try {
    url = new URL(source.src)
  } catch {
    return fail('The registered remote source is invalid.', 403)
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    return fail('The registered remote source is not allowed.', 403)
  }

  if (headOnly) {
    const probe = await fetch(url, {
      headers: { Range: 'bytes=0-0' },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null)
    if (!probe || (!probe.ok && probe.status !== 206)) return fail('The remote source could not be reached.', 502)
    void probe.body?.cancel().catch(() => {})
    const total = Number(/bytes \d+-\d+\/(\d+)/.exec(probe.headers.get('content-range') || '')?.[1] || 0)
    const headers = new Headers({ ...streamHeaders, 'Content-Type': videoContentType(url.pathname) })
    if (Number.isFinite(total) && total > 0) headers.set('Content-Length', String(total))
    return new Response(null, { status: 200, headers })
  }

  const upstreamHeaders = new Headers()
  const range = request.headers.get('range')
  if (range) upstreamHeaders.set('Range', range)

  let upstream: Response
  try {
    upstream = await fetch(url, {
      headers: upstreamHeaders,
      redirect: 'error',
      cache: 'no-store',
      signal: request.signal,
    })
  } catch {
    return fail('The remote source could not be reached.', 502)
  }

  if (upstream.status === 416) {
    const contentRange = upstream.headers.get('content-range')
    return fail('Requested range is not satisfiable.', 416, contentRange ? { 'Content-Range': contentRange } : {})
  }
  if (!upstream.ok || !upstream.body) return fail('The remote source could not be reached.', 502)

  const contentType = (upstream.headers.get('content-type') || '').toLowerCase()
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    return fail('The remote source did not return a video file.', 502)
  }

  const headers = new Headers({
    ...streamHeaders,
    'Content-Type': contentType.startsWith('video/') ? contentType.split(';')[0] : videoContentType(url.pathname),
  })
  const length = upstream.headers.get('content-length')
  if (length) headers.set('Content-Length', length)
  const contentRange = upstream.headers.get('content-range')
  if (contentRange) headers.set('Content-Range', contentRange)
  const acceptRanges = upstream.headers.get('accept-ranges')
  if (acceptRanges) headers.set('Accept-Ranges', acceptRanges)

  return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers })
}

async function serveSubtitle(source: CatalogSource, rawIndex: string): Promise<Response> {
  const index = Number(rawIndex)
  const track = Number.isSafeInteger(index) && index >= 0 ? source.subtitles?.[index] : undefined
  if (!track) return fail('Subtitle track not found.', 404)

  if (track.vtt) return new Response(track.vtt, { status: 200, headers: subtitleHeaders() })
  if (!track.src) return fail('Subtitle track not found.', 404)

  if (track.src.startsWith('/media/')) {
    try {
      const relative = safeMediaRelativePath(track.src)
      if (!relative) return fail('Invalid subtitle path.', 400)
      const [root, file] = await Promise.all([mediaRootReal(), realpath(inputFor(track.src))])
      if (!file.startsWith(root + path.sep)) return fail('Invalid subtitle path.', 400)
      const raw = await readFile(file, 'utf8')
      const body = raw.replace(/^\uFEFF/, '').startsWith('WEBVTT') ? raw : srtToVtt(raw)
      return new Response(body, { status: 200, headers: subtitleHeaders() })
    } catch {
      return fail('The subtitle file is missing.', 404)
    }
  }

  const validated = validateSubtitleTrack(track, allowedHosts())
  if (!validated?.src) return fail('The subtitle source is not allowed.', 403)
  const upstream = await fetch(validated.src, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null)
  if (!upstream?.ok) return fail('The subtitle could not be loaded.', 502)
  const text = (await upstream.text()).slice(0, 2_000_000)
  const body = extensionOf(validated.src) === '.vtt' && text.replace(/^\uFEFF/, '').startsWith('WEBVTT') ? text : srtToVtt(text)
  return new Response(body, { status: 200, headers: subtitleHeaders() })
}

async function handle(request: NextRequest, context: RouteContext, headOnly: boolean): Promise<Response> {
  const { id: rawId } = await context.params
  const id = Number(rawId)
  if (!Number.isSafeInteger(id) || id <= 0) return fail('Invalid title id.', 400)

  const search = request.nextUrl.searchParams
  const mediaType = search.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(search.get('season'))
  const episode = Number(search.get('episode'))
  if (mediaType === 'tv' && (!Number.isSafeInteger(season) || season < 1 || !Number.isSafeInteger(episode) || episode < 1)) {
    return fail('Invalid season or episode.', 400)
  }

  const resolved = await resolveSource(id, mediaType, season, episode)
  if (!resolved) return fail('No authorised media source is registered for this title.', 404)
  const source = resolved.source

  const sid = search.get('sid')
  if (sid !== null) return serveSubtitle(source, sid)

  if (source.blob) {
    // Public Blob files already answer Range requests at the CDN, so redirect
    // instead of proxying the video through a serverless function.
    return new Response(null, {
      status: 307,
      headers: { Location: source.blob.url, 'Cache-Control': 'private, no-store' },
    })
  }

  if (source.src.startsWith('/media/')) {
    try {
      const [root, file] = await Promise.all([mediaRootReal(), realpath(inputFor(source.src))])
      if (!file.startsWith(root + path.sep)) return fail('Invalid media path.', 400)
      return await serveLocalVideo(file, request, headOnly)
    } catch (error) {
      if (error instanceof Error && error.message === 'Invalid local media path') return fail('Invalid media path.', 400)
      console.error('[J4] Playback error:', error instanceof Error ? error.message : error)
      return fail('The media file could not be opened.', 404)
    }
  }

  return serveRemoteVideo(source, request, headOnly)
}

export async function GET(request: NextRequest, context: RouteContext) {
  return handle(request, context, false)
}

export async function HEAD(request: NextRequest, context: RouteContext) {
  return handle(request, context, true)
}
