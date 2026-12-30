import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { extensionOf, sanitizeFilename } from '@/lib/media-rules'
import { resolveSource } from '@/lib/sources'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const fail = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })

const querySchema = z.object({
  id: z.coerce.number().int().min(1).max(999_999_999_999),
  type: z.enum(['movie', 'tv']).default('movie'),
  season: z.coerce.number().int().min(1).max(200).optional(),
  episode: z.coerce.number().int().min(1).max(5000).optional(),
})

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) return fail('Invalid title id or episode.', 400)
  const { id, type, season, episode } = parsed.data
  if (type === 'tv' && (!season || !episode)) return fail('TV downloads need a season and episode number.', 400)

  const resolved = await resolveSource(id, type, season, episode)
  if (!resolved) return fail('This title or episode has no authorised direct video file configured on J4 MOVIES.', 404)
  const { source } = resolved

  if (request.nextUrl.searchParams.has('file')) {
    return fail('Downloads must be prepared through the authorised download process.', 409)
  }

  const extension = extensionOf(source.src) || '.mp4'
  const filename = `${sanitizeFilename(source.title)} (${source.year})${extension}`
  return NextResponse.json(
    { title: source.title, year: source.year, filename },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
