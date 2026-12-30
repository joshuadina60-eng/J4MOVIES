import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse } from '@/lib/api'
import { getLibraryMovie, libraryMovieToDetail } from '@/lib/library'
import { isCustomMovieId } from '@/lib/media-rules'
import { getMovieDetail, TmdbError } from '@/lib/tmdb'
import type { MovieDetailResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

const idSchema = z.coerce.number().int().positive()

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) {
    return errorResponse(400, 'INVALID_ID', 'Movie id must be a positive integer, e.g. /api/movies/603.')
  }

  if (isCustomMovieId(parsed.data)) {
    const libraryMovie = await getLibraryMovie(parsed.data)
    if (!libraryMovie) return errorResponse(404, 'NOT_FOUND', 'Film not found.')
    const body: MovieDetailResponse = { data: libraryMovieToDetail(libraryMovie) }
    return jsonResponse(body)
  }

  try {
    const movie = await getMovieDetail(parsed.data)
    const body: MovieDetailResponse = { data: movie }
    return jsonResponse(body)
  } catch (error) {
    if (error instanceof TmdbError && error.status === 404) {
      const libraryMovie = await getLibraryMovie(parsed.data)
      if (libraryMovie) {
        const body: MovieDetailResponse = { data: libraryMovieToDetail(libraryMovie) }
        return jsonResponse(body)
      }
    }
    return handleRouteError(error)
  }
}
