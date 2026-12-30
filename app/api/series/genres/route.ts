import { handleRouteError, jsonResponse } from '@/lib/api'
import { getTvGenres } from '@/lib/tmdb'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const genres = await getTvGenres()
    return jsonResponse({ data: genres }, {
      cacheControl: 'public, s-maxage=86400, stale-while-revalidate=86400',
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
