import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse, parseQuery } from '@/lib/api'
import { searchMovies, searchTvShows } from '@/lib/tmdb'

export const dynamic = 'force-dynamic'
const querySchema = z.object({
  q: z.string().trim().min(1, 'search term cannot be empty').max(100, 'keep the search term under 100 characters'),
  type: z.enum(['all', 'movie', 'tv']).default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
})

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  if (!params.has('q')) return errorResponse(400, 'MISSING_QUERY', 'Add a search term with ?q=<title>.')
  const parsed = parseQuery(querySchema, Object.fromEntries(params))
  if (!parsed.ok) return errorResponse(400, 'INVALID_QUERY', parsed.message)
  try {
    const { q, page, type } = parsed.data
    if (type === 'movie') return jsonResponse(await searchMovies({ query: q, page }))
    if (type === 'tv') return jsonResponse(await searchTvShows({ query: q, page }))
    const [movies, shows] = await Promise.all([searchMovies({ query: q, page }), searchTvShows({ query: q, page })])
    const combined = [
      ...movies.data.map(item => ({ ...item, mediaType: 'movie' as const })),
      ...shows.data.map(item => ({ ...item, mediaType: 'tv' as const })),
    ].sort((a, b) => b.popularity - a.popularity || b.rating - a.rating || a.id - b.id)
    const unique = combined.filter((item, index, all) => all.findIndex(other => other.mediaType === item.mediaType && other.id === item.id) === index)
    return jsonResponse({ data: unique, meta: { page, totalPages: Math.max(movies.meta.totalPages, shows.meta.totalPages), totalResults: movies.meta.totalResults + shows.meta.totalResults, query: q } })
  } catch (error) { return handleRouteError(error) }
}
