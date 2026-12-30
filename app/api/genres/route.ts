import { handleRouteError, jsonResponse } from '@/lib/api'
import { getGenres } from '@/lib/tmdb'
import type { GenresResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const genres = await getGenres()
    const body: GenresResponse = { data: genres }
    return jsonResponse(body, {
      cacheControl: 'public, s-maxage=86400, stale-while-revalidate=86400',
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
