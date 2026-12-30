import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const ADMIN_COOKIE = 'j4_admin_session'
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000
/** Shortest token the server will accept so a configured passphrase still works. */
export const MIN_ADMIN_TOKEN_LENGTH = 8
/** Length at or above which a token is treated as a strong random secret. */
export const RECOMMENDED_ADMIN_TOKEN_LENGTH = 24

/** The admin token is only ever read on the server from the environment. */
export function readAdminToken(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = env.J4_ADMIN_UPLOAD_TOKEN?.trim()
  return token ? token : null
}

export function isAdminConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const token = readAdminToken(env)
  return Boolean(token && token.length >= MIN_ADMIN_TOKEN_LENGTH)
}

/** True when the configured token is long enough to resist online guessing. */
export function isAdminTokenStrong(env: NodeJS.ProcessEnv = process.env): boolean {
  const token = readAdminToken(env)
  return Boolean(token && token.length >= RECOMMENDED_ADMIN_TOKEN_LENGTH)
}

function safeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest()
  const right = createHash('sha256').update(b).digest()
  return timingSafeEqual(left, right)
}

export function verifyAdminToken(supplied: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!isAdminConfigured(env)) return false
  const expected = readAdminToken(env)
  if (!expected || typeof supplied !== 'string' || !supplied) return false
  return safeEqual(supplied, expected)
}

const revocationStore = globalThis as unknown as { j4RevokedSessions?: Map<string, number> }
const revokedSessions = (revocationStore.j4RevokedSessions ??= new Map<string, number>())

function pruneRevoked(now: number): void {
  for (const [signature, expiresAt] of revokedSessions) {
    if (expiresAt * 1000 <= now) revokedSessions.delete(signature)
  }
}

/**
 * Logout revokes the session token inside this server process. Tokens are
 * stateless, so on multi-instance hosting another instance may still accept
 * the token until it expires; the eight-hour lifetime bounds that window.
 */
export function revokeSessionToken(token: string | undefined | null, now: number = Date.now()): void {
  const match = /^v1\.(\d{1,12})\.([0-9a-f]{64})$/.exec(token ?? '')
  if (!match) return
  pruneRevoked(now)
  revokedSessions.set(match[2], Number(match[1]))
}

export function isSessionRevoked(token: string | undefined | null, now: number = Date.now()): boolean {
  const match = /^v1\.(\d{1,12})\.([0-9a-f]{64})$/.exec(token ?? '')
  if (!match) return false
  pruneRevoked(now)
  return revokedSessions.has(match[2])
}

function sessionKey(secret: string): Buffer {
  return createHash('sha256').update(`j4-admin-session-v1\u0000${secret}`).digest()
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', sessionKey(secret)).update(payload).digest('hex')
}

/** Stateless signed session cookie: `v1.<expiresAt>.<hmac>`. */
export function createSessionToken(
  ttlMs: number = ADMIN_SESSION_TTL_MS,
  now: number = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const secret = readAdminToken(env)
  if (!secret || !isAdminConfigured(env) || !Number.isFinite(ttlMs) || ttlMs <= 0) return null
  const expiresAt = Math.floor((now + ttlMs) / 1000)
  const payload = `v1.${expiresAt}`
  return `${payload}.${sign(payload, secret)}`
}

export function verifySessionToken(
  token: string | undefined | null,
  now: number = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const secret = readAdminToken(env)
  if (!secret || !isAdminConfigured(env) || typeof token !== 'string') return false
  const match = /^v1\.(\d{1,12})\.([0-9a-f]{64})$/.exec(token)
  if (!match) return false
  const expiresAt = Number(match[1])
  if (!Number.isSafeInteger(expiresAt) || expiresAt * 1000 <= now) return false
  if (!safeEqual(match[2], sign(`v1.${expiresAt}`, secret))) return false
  return !isSessionRevoked(token, now)
}
