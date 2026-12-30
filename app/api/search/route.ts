import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse, parseQuery } from '@/lib/api'
import { libraryMovieToSummary, listLibraryMovies } from '@/lib/library'
import { searchVariants } from '@/lib/search-variants'
import { searchMovies, searchTvShows } from '@/lib/tmdb'
import type { SearchItem, SearchResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

const querySchema = z.object({
  q: z.string().trim().min(1, 'search term cannot be empty').max(100, 'keep the search term under 100 characters'),
  type: z.enum(['all', 'movie', 'tv']).default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
})

type SearchType = 'all' | 'movie' | 'tv'

/** Titles added to the J4 MOVIES library (admin uploads missing from TMDB) match first. */
async function libraryMatches(query: string, type: SearchType, page: number): Promise<SearchItem[]> {
  if (type === 'tv' || page > 1) return []
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const movies = await listLibraryMovies()
  return movies
    .filter((movie) => movie.title.toLowerCase().includes(needle) || movie.description.toLowerCase().includes(needle))
    .map((movie) => ({ ...libraryMovieToSummary(movie), mediaType: 'movie' as const }))
}

async function searchOnce(query: string, type: SearchType, page: number): Promise<SearchResponse> {
  const extra = await libraryMatches(query, type, page).catch(() => [])
  const merge = (items: SearchItem[], meta: SearchResponse['meta']): SearchResponse => {
    const combined = [...extra, ...items].filter(
      (item, index, all) => all.findIndex((other) => other.mediaType === item.mediaType && other.id === item.id) === index,
    )
    return {
      data: combined,
      meta: { ...meta, totalResults: meta.totalResults + extra.length },
    }
  }

  if (type === 'movie') {
    const movies = await searchMovies({ query, page })
    return merge(
      movies.data.map((item) => ({ ...item, mediaType: 'movie' as const })),
      movies.meta,
    )
  }
  if (type === 'tv') {
    const shows = await searchTvShows({ query, page })
    return merge(
      shows.data.map((item) => ({ ...item, mediaType: 'tv' as const })),
      shows.meta,
    )
  }

  const [movies, shows] = await Promise.all([searchMovies({ query, page }), searchTvShows({ query, page })])
  const combined: SearchItem[] = [
    ...movies.data.map((item) => ({ ...item, mediaType: 'movie' as const })),
    ...shows.data.map((item) => ({ ...item, mediaType: 'tv' as const })),
  ].sort((a, b) => b.popularity - a.popularity || b.rating - a.rating || a.id - b.id)
  return merge(combined, {
    page,
    totalPages: Math.max(movies.meta.totalPages, shows.meta.totalPages),
    totalResults: movies.meta.totalResults + shows.meta.totalResults,
    query,
  })
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  if (!params.has('q')) return errorResponse(400, 'MISSING_QUERY', 'Add a search term with ?q=<title>.')
  const parsed = parseQuery(querySchema, Object.fromEntries(params))
  if (!parsed.ok) return errorResponse(400, 'INVALID_QUERY', parsed.message)

  const { q, type, page } = parsed.data
  try {
    const exact = await searchOnce(q, type, page)
    if (exact.data.length > 0 || page > 1) return jsonResponse(exact)

    // Nothing matched the full query: retry with progressively shorter forms.
    for (const variant of searchVariants(q).slice(0, 3)) {
      const relaxed = await searchOnce(variant, type, page)
      if (relaxed.data.length > 0) {
        return jsonResponse({
          data: relaxed.data,
          meta: { ...relaxed.meta, query: variant, closest: true },
        })
      }
    }
    return jsonResponse(exact)
  } catch (error) {
    return handleRouteError(error)
  }
}
