import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { clientIp } from '@/lib/api'
import { getSource } from '@/lib/catalog'
import { limits } from '@/lib/config'
import { extensionOf, sanitizeFilename } from '@/lib/media-rules'
import { rateLimit } from '@/lib/rate-limit'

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

/**
 * Saves an authorised library file that is already stored in Vercel Blob.
 * Used on hosts without FFmpeg, where the watermarked transcode pipeline is
 * unavailable: the viewer receives the exact file registered in the catalog
 * as an attachment instead of a re-encoded copy.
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

  const source = await getSource(id, type, season, episode)
  const blob = source?.blob
  if (!source || !blob) {
    return fail('No authorised downloadable file is registered for this title or episode.', 404)
  }

  const maxBytes = limits.maxDownloadBytes()
  if (blob.bytes && blob.bytes > maxBytes) {
    return fail('This title exceeds the configured download size limit.', 413)
  }

  let upstream: Response
  try {
    upstream = await fetch(blob.url, { cache: 'no-store' })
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
  const asciiName = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  const contentType = upstream.headers.get('content-type') || 'video/mp4'

  const headers = new Headers({
    'Content-Type': contentType,
    'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  const length = Number.isFinite(declared) && declared > 0 ? declared : (blob.bytes ?? 0)
  if (length > 0) headers.set('Content-Length', String(length))

  return new Response(upstream.body, { status: 200, headers })
}
