import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse, parseQuery } from '@/lib/api'
import { searchMovies } from '@/lib/tmdb'

export const dynamic = 'force-dynamic'

const querySchema = z.object({
  q: z.string().trim().min(1, 'search term cannot be empty').max(100, 'keep the search term under 100 characters'),
  page: z.coerce.number().int().min(1).max(500).default(1),
})

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  if (!searchParams.has('q')) {
    return errorResponse(400, 'MISSING_QUERY', 'Add a search term with ?q=<film title>.')
  }

  const parsed = parseQuery(querySchema, Object.fromEntries(searchParams))
  if (!parsed.ok) return errorResponse(400, 'INVALID_QUERY', parsed.message)

  try {
    const result = await searchMovies({ query: parsed.data.q, page: parsed.data.page })
    return jsonResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
