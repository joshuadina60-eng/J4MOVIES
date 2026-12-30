import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { errorResponse, handleRouteError, jsonResponse, parseQuery } from '@/lib/api'
import { listMovies } from '@/lib/tmdb'
import { COLLECTIONS } from '@/lib/types'

export const dynamic = 'force-dynamic'

const querySchema = z.object({
  collection: z.enum(COLLECTIONS).default('trending'),
  genre: z.coerce.number().int().positive().optional(),
  country: z.string().regex(/^[A-Z]{2}$/).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
})

export async function GET(request: NextRequest) {
  const parsed = parseQuery(querySchema, Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.ok) return errorResponse(400, 'INVALID_QUERY', parsed.message)

  try {
    const result = await listMovies(parsed.data)
    return jsonResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
