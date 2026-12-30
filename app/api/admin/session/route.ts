import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_TTL_MS,
  createSessionToken,
  isAdminConfigured,
  isAdminTokenStrong,
  MIN_ADMIN_TOKEN_LENGTH,
  RECOMMENDED_ADMIN_TOKEN_LENGTH,
  revokeSessionToken,
  verifyAdminToken,
  verifySessionToken,
} from '@/lib/admin-auth'
import { clientIp } from '@/lib/api'
import { limits, mediaBackend } from '@/lib/config'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const loginSchema = z.object({ token: z.string().min(1).max(512) })

function isSecureRequest(request: NextRequest): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  if (forwarded) return forwarded === 'https'
  return request.nextUrl.protocol === 'https:'
}

function sessionCookieOptions(request: NextRequest) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: isSecureRequest(request),
    // The session cookie is only sent to admin API routes.
    path: '/api/admin',
    maxAge: Math.floor(ADMIN_SESSION_TTL_MS / 1000),
  }
}

export async function GET(request: NextRequest) {
  return NextResponse.json(
    {
      authenticated: verifySessionToken(request.cookies.get(ADMIN_COOKIE)?.value),
      configured: isAdminConfigured(),
      weakToken: isAdminConfigured() && !isAdminTokenStrong(),
      recommendedTokenLength: RECOMMENDED_ADMIN_TOKEN_LENGTH,
      limits: {
        maxUploadBytes: limits.maxUploadBytes(),
        maxDownloadBytes: limits.maxDownloadBytes(),
        videoExtensions: limits.videoExtensions(),
        uploadMode: mediaBackend(),
      },
    },
    { headers: noStore },
  )
}

export async function POST(request: NextRequest) {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      {
        error: `Admin access is not configured on this server. Set J4_ADMIN_UPLOAD_TOKEN (at least ${MIN_ADMIN_TOKEN_LENGTH} characters) in the server environment.`,
      },
      { status: 503, headers: noStore },
    )
  }

  const limit = rateLimit(`admin-login:${clientIp(request)}`, 10, 10 * 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Try again later.' },
      { status: 429, headers: { ...noStore, 'Retry-After': String(limit.retryAfterSeconds) } },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Send a JSON body: { "token": "..." }.' }, { status: 400, headers: noStore })
  }
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter your admin access token.' }, { status: 400, headers: noStore })
  }

  if (!verifyAdminToken(parsed.data.token)) {
    return NextResponse.json({ error: 'That admin token is not valid.' }, { status: 401, headers: noStore })
  }

  const session = createSessionToken()
  if (!session) {
    return NextResponse.json({ error: 'Admin sessions are unavailable on this server.' }, { status: 503, headers: noStore })
  }

  const response = NextResponse.json({ authenticated: true }, { headers: noStore })
  response.cookies.set(ADMIN_COOKIE, session, sessionCookieOptions(request))
  return response
}

export async function DELETE(request: NextRequest) {
  revokeSessionToken(request.cookies.get(ADMIN_COOKIE)?.value)
  const response = NextResponse.json({ authenticated: false }, { headers: noStore })
  response.cookies.set(ADMIN_COOKIE, '', { ...sessionCookieOptions(request), maxAge: 0 })
  return response
}
