import { NextResponse } from 'next/server'
import type { ZodType } from 'zod'
import { TmdbError } from './tmdb'
import type { ApiErrorBody } from './types'

const DEFAULT_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=600'
export const NO_STORE = 'no-store'

export function jsonResponse<T>(
  body: T,
  options: { status?: number; cacheControl?: string } = {},
) {
  const { status = 200, cacheControl = DEFAULT_CACHE_CONTROL } = options
  return NextResponse.json(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': cacheControl,
    },
  })
}

export function errorResponse(status: number, code: string, message: string, extraHeaders: Record<string, string> = {}) {
  const body: ApiErrorBody = { error: { code, message } }
  return NextResponse.json(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': NO_STORE,
      ...extraHeaders,
    },
  })
}

export function parseQuery<T>(
  schema: ZodType<T>,
  input: Record<string, string>,
): { ok: true; data: T } | { ok: false; message: string } {
  const result = schema.safeParse(input)
  if (result.success) return { ok: true, data: result.data }
  const issue = result.error.issues[0]
  const field = issue?.path?.length ? issue.path.join('.') : 'query'
  return { ok: false, message: `${field}: ${issue?.message ?? 'invalid value'}` }
}

export function handleRouteError(error: unknown) {
  if (error instanceof TmdbError) {
    return errorResponse(error.status, error.code, error.message)
  }
  console.log('[v0] Unexpected API error', error)
  return errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong while fetching movie data.')
}

/** Best-effort client address for rate limiting behind Vercel/Render proxies. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const candidate = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip')?.trim() || ''
  return candidate.slice(0, 64) || 'unknown'
}
