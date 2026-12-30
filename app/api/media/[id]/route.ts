import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { Readable } from 'node:stream'
import { getSource, inputFor } from '@/lib/catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

function parseRange(value: string | null, size: number) {
  if (!value) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim())
  if (!match || (!match[1] && !match[2])) throw new Error('invalid')
  let start: number
  let end: number
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) throw new Error('invalid')
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] ? Number(match[2]) : size - 1
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) throw new Error('invalid')
    end = Math.min(end, size - 1)
  }
  if (start >= size || start > end) throw new Error('unsatisfied')
  return { start, end }
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const id = Number((await params).id.replace(/\.mp4$/i, ''))
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: 'Invalid movie ID.' }, { status: 400 })
  const type = request.nextUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(request.nextUrl.searchParams.get('season'))
  const episode = Number(request.nextUrl.searchParams.get('episode'))
  const source = await getSource(id, type, season, episode)
  if (!source?.src.startsWith('/media/')) {
    return NextResponse.json({ error: 'A local movie file is not available.' }, { status: 404 })
  }

  try {
    const candidate = inputFor(source.src)
    const [file, root] = await Promise.all([
      realpath(candidate),
      realpath(process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public/media')),
    ])
    if (!file.startsWith(root + path.sep)) return NextResponse.json({ error: 'Invalid movie file path.' }, { status: 400 })
    const info = await stat(file)
    if (!info.isFile()) return NextResponse.json({ error: 'Movie file not found.' }, { status: 404 })
    let range
    try {
      range = parseRange(request.headers.get('range'), info.size)
    } catch (error) {
      if ((error as Error).message === 'unsatisfied') {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } })
      }
      return NextResponse.json({ error: 'Invalid byte range.' }, { status: 416 })
    }
    const start = range?.start ?? 0
    const end = range?.end ?? info.size - 1
    const contentType = ({
      '.mp4': 'video/mp4',
      '.m4v': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
    } as Record<string, string>)[path.extname(file).toLowerCase()] || 'application/octet-stream'
    const headers = new Headers({
      'Content-Type': contentType,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${info.size}`)
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
      status: range ? 206 : 200,
      headers,
    })
  } catch (error) {
    console.error('J4 movie playback error:', error)
    return NextResponse.json({ error: 'The movie file could not be opened.' }, { status: 500 })
  }
}
