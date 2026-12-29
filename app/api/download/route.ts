import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { getSource, inputFor } from '@/lib/catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
const safeName = (title: string, year: number, src: string) => `${title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim() || 'J4 MOVIES'} (${year})${path.extname(new URL(src, 'https://local.invalid').pathname).toLowerCase() || '.mp4'}`

function parseRange(value: string | null, size: number) {
  if (!value) return null
  // A single byte range is supported. Multiple ranges are intentionally rejected.
  const m = /^bytes=(\d*)-(\d*)$/.exec(value.trim())
  if (!m || (!m[1] && !m[2])) throw new Error('range')
  let start: number, end: number
  if (!m[1]) {
    const suffix = Number(m[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) throw new Error('range')
    start = Math.max(0, size - suffix); end = size - 1
  } else {
    start = Number(m[1]); end = m[2] ? Number(m[2]) : size - 1
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) throw new Error('range')
    end = Math.min(end, size - 1)
  }
  if (start >= size || start > end) throw new Error('unsatisfied')
  return { start, end }
}

export async function GET(request: NextRequest) {
  const id = Number(request.nextUrl.searchParams.get('movie'))
  if (!Number.isSafeInteger(id) || id <= 0) return fail('Invalid movie ID.', 400)
  const source = await getSource(id)
  if (!source) return fail('This movie has no authorised direct video file configured on J4 MOVIES.', 404)
  if (!request.nextUrl.searchParams.has('file')) return NextResponse.json({ title: source.title, year: source.year, filename: safeName(source.title, source.year, source.src) }, { headers: { 'Cache-Control': 'no-store' } })

  const name = safeName(source.title, source.year, source.src)
  const range = request.headers.get('range')
  try {
    if (source.src.startsWith('/media/')) {
      const candidate = inputFor(source.src)
      const [file, root] = await Promise.all([realpath(candidate), realpath(path.join(process.cwd(), 'public/media'))])
      if (!file.startsWith(root + path.sep)) return fail('Invalid local media path.', 400)
      const info = await stat(file)
      if (!info.isFile()) return fail('The configured movie file was not found.', 404)
      let part
      try { part = parseRange(range, info.size) } catch (e) {
        if ((e as Error).message === 'unsatisfied') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } })
        return fail('Invalid byte range.', 416)
      }
      const start = part?.start ?? 0, end = part?.end ?? info.size - 1
      const headers = new Headers({ 'Content-Type': ({ '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.mp4': 'video/mp4' } as Record<string, string>)[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
      if (part) headers.set('Content-Range', `bytes ${start}-${end}/${info.size}`)
      return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, { status: part ? 206 : 200, headers })
    }

    const upstream = await fetch(source.src, { headers: range ? { Range: range } : {}, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(60000) })
    if (!upstream.ok || !upstream.body) return fail(`The authorised movie server could not provide the file (HTTP ${upstream.status}).`, upstream.status === 404 ? 404 : 502)
    const type = upstream.headers.get('content-type') || 'application/octet-stream'
    if (type.includes('text/html') || type.includes('application/json')) return fail('The configured link returned a webpage, not a direct video file.', 502)
    const headers = new Headers({ 'Content-Type': type, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
    for (const key of ['content-length', 'content-range', 'accept-ranges']) {
      const value = upstream.headers.get(key)
      if (value) headers.set(key, value)
    }
    return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers })
  } catch (error) {
    console.error('J4 download source error:', error)
    return fail('The authorised movie server is unreachable or timed out. Please try again.', 502)
  }
}
