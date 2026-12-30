import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/api'
import { getTvDetail, getTvSeason } from '@/lib/tmdb'

export const dynamic = 'force-dynamic'

const idSchema = z.coerce.number().int().positive()
const seasonSchema = z.coerce.number().int().min(1).max(200)

/** GET /api/series/:id returns series details; add ?season=N for that season's episodes. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const parsedId = idSchema.safeParse((await params).id)
  if (!parsedId.success) {
    return errorResponse(400, 'INVALID_ID', 'Series id must be a positive integer, e.g. /api/series/1396.')
  }

  const seasonParam = request.nextUrl.searchParams.get('season')
  try {
    if (seasonParam === null) {
      return jsonResponse({ data: await getTvDetail(parsedId.data) })
    }
    const parsedSeason = seasonSchema.safeParse(seasonParam)
    if (!parsedSeason.success) {
      return errorResponse(400, 'INVALID_SEASON', 'season must be a positive integer.')
    }
    const episodes = await getTvSeason(parsedId.data, parsedSeason.data)
    return jsonResponse({ data: { season: parsedSeason.data, episodes } })
  } catch (error) {
    return handleRouteError(error)
  }
}
