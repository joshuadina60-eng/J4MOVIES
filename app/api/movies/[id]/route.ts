import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/api'
import { getMovieDetail } from '@/lib/tmdb'
import type { MovieDetailResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

const idSchema = z.coerce.number().int().positive()

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) {
    return errorResponse(400, 'INVALID_ID', 'Movie id must be a positive integer, e.g. /api/movies/603.')
  }

  try {
    const movie = await getMovieDetail(parsed.data)
    const body: MovieDetailResponse = { data: movie }
    return jsonResponse(body)
  } catch (error) {
    return handleRouteError(error)
  }
}
