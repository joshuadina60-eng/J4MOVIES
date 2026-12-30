import type { NextRequest } from 'next/server'
import { ADMIN_COOKIE, verifyAdminToken, verifySessionToken } from '@/lib/admin-auth'

function bearerToken(request: NextRequest): string | null {
  const header = request.headers.get('authorization') || ''
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match ? match[1].trim() : null
}

/**
 * Admin routes accept either the server-side bearer token (scripts, CI) or the
 * signed HttpOnly session cookie issued by POST /api/admin/session.
 */
export function authorizeAdmin(request: NextRequest): boolean {
  const bearer = bearerToken(request)
  if (bearer && verifyAdminToken(bearer)) return true
  return verifySessionToken(request.cookies.get(ADMIN_COOKIE)?.value)
}

export function usesSessionCookie(request: NextRequest): boolean {
  return !bearerToken(request) && Boolean(request.cookies.get(ADMIN_COOKIE)?.value)
}

/** CSRF defence for cookie-authenticated mutations: the browser origin must match this host. */
export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host')
  if (!host) return false
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase()
  } catch {
    return false
  }
}

export function canMutateWithSession(request: NextRequest): boolean {
  return !usesSessionCookie(request) || isSameOrigin(request)
}
