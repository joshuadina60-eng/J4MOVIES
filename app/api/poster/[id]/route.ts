import { NextRequest, NextResponse } from 'next/server'
import { allowedHosts, readCatalog } from '@/lib/catalog'
import { isCustomMovieId, validatePosterUrl } from '@/lib/media-rules'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_POSTER_BYTES = 6 * 1024 * 1024

type RouteContext = { params: Promise<{ id: string }> }

/**
 * Serves the poster attached to an administrator-added library title through
 * our own origin, so customer pages never expose the storage host or require
 * it to be allow-listed for images.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!isCustomMovieId(id)) return new NextResponse(null, { status: 404 })

  let poster: string | undefined
  try {
    poster = (await readCatalog())[String(id)]?.meta?.poster
  } catch {
    poster = undefined
  }
  const url = validatePosterUrl(poster, allowedHosts())
  if (!url) return new NextResponse(null, { status: 404 })

  let upstream: Response
  try {
    upstream = await fetch(url, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
  if (!upstream.ok || !upstream.body) return new NextResponse(null, { status: 502 })

  const contentType = (upstream.headers.get('content-type') || '').toLowerCase()
  if (!contentType.startsWith('image/')) {
    await upstream.body.cancel().catch(() => {})
    return new NextResponse(null, { status: 502 })
  }
  const declared = Number(upstream.headers.get('content-length') || 0)
  if (Number.isFinite(declared) && declared > MAX_POSTER_BYTES) {
    await upstream.body.cancel().catch(() => {})
    return new NextResponse(null, { status: 413 })
  }

  const headers = new Headers({
    'Content-Type': contentType.split(';')[0],
    'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
    'X-Content-Type-Options': 'nosniff',
  })
  if (Number.isFinite(declared) && declared > 0) headers.set('Content-Length', String(declared))
  return new Response(upstream.body, { status: 200, headers })
}
