import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ADMIN_SESSION_TTL_MS,
  createSessionToken,
  isAdminConfigured,
  isAdminTokenStrong,
  MIN_ADMIN_TOKEN_LENGTH,
  RECOMMENDED_ADMIN_TOKEN_LENGTH,
  revokeSessionToken,
  verifyAdminToken,
  verifySessionToken,
} from '../lib/admin-auth.ts'

const SECRET = 'test-admin-token-that-is-long-enough-123456'
const env = { J4_ADMIN_UPLOAD_TOKEN: SECRET } as unknown as NodeJS.ProcessEnv

test('admin access fails closed when the token is missing or too short', () => {
  assert.equal(isAdminConfigured({} as NodeJS.ProcessEnv), false)
  assert.equal(isAdminConfigured({ J4_ADMIN_UPLOAD_TOKEN: '   ' } as unknown as NodeJS.ProcessEnv), false)
  assert.equal(isAdminConfigured({ J4_ADMIN_UPLOAD_TOKEN: 'short' } as unknown as NodeJS.ProcessEnv), false)
  assert.equal(isAdminConfigured({ J4_ADMIN_UPLOAD_TOKEN: 'x'.repeat(MIN_ADMIN_TOKEN_LENGTH - 1) } as unknown as NodeJS.ProcessEnv), false)
  assert.equal(isAdminConfigured({ J4_ADMIN_UPLOAD_TOKEN: 'x'.repeat(MIN_ADMIN_TOKEN_LENGTH) } as unknown as NodeJS.ProcessEnv), true)
  assert.equal(isAdminConfigured(env), true)
  assert.equal(verifyAdminToken(SECRET, {} as unknown as NodeJS.ProcessEnv), false)
})

test('short configured tokens are accepted but flagged as weak', () => {
  const shortToken = { J4_ADMIN_UPLOAD_TOKEN: 'ADMIN1@W' } as unknown as NodeJS.ProcessEnv
  assert.equal(isAdminConfigured(shortToken), true)
  assert.equal(verifyAdminToken('ADMIN1@W', shortToken), true)
  assert.equal(isAdminTokenStrong(shortToken), false)
  assert.equal(isAdminTokenStrong({ J4_ADMIN_UPLOAD_TOKEN: 'x'.repeat(RECOMMENDED_ADMIN_TOKEN_LENGTH) } as unknown as NodeJS.ProcessEnv), true)
  assert.equal(isAdminTokenStrong(env), true)
  assert.equal(isAdminTokenStrong({} as NodeJS.ProcessEnv), false)
})

test('the configured token is verified by exact match', () => {
  assert.equal(verifyAdminToken(SECRET, env), true)
  assert.equal(verifyAdminToken(`${SECRET}x`, env), false)
  assert.equal(verifyAdminToken(SECRET.slice(0, -1), env), false)
  assert.equal(verifyAdminToken('', env), false)
})

test('session tokens verify until they expire', () => {
  const now = 1_700_000_000_000
  const token = createSessionToken(ADMIN_SESSION_TTL_MS, now, env)
  assert.ok(token)
  assert.equal(verifySessionToken(token, now + 1000, env), true)
  assert.equal(verifySessionToken(token, now + ADMIN_SESSION_TTL_MS - 1000, env), true)
  assert.equal(verifySessionToken(token, now + ADMIN_SESSION_TTL_MS + 1000, env), false)
})

test('session tokens are rejected when tampered with or signed by another secret', () => {
  const now = 1_700_000_000_000
  const token = createSessionToken(ADMIN_SESSION_TTL_MS, now, env)
  assert.ok(token)
  const [version, expiresAt, signature] = token!.split('.')
  const flipped = `${version}.${expiresAt}.${signature.slice(0, -1)}${signature.endsWith('0') ? '1' : '0'}`
  assert.equal(verifySessionToken(flipped, now, env), false)
  assert.equal(verifySessionToken(`${version}.${Number(expiresAt) + 999}.${signature}`, now, env), false)
  assert.equal(verifySessionToken('not-a-session', now, env), false)
  assert.equal(verifySessionToken(undefined, now, env), false)
  assert.equal(verifySessionToken(token, now, { J4_ADMIN_UPLOAD_TOKEN: 'another-long-admin-token-987654321' } as unknown as NodeJS.ProcessEnv), false)
  assert.equal(createSessionToken(ADMIN_SESSION_TTL_MS, now, {} as NodeJS.ProcessEnv), null)
})

test('revoked sessions stop verifying immediately', () => {
  const now = 1_700_000_500_000
  const token = createSessionToken(ADMIN_SESSION_TTL_MS, now, env)
  assert.ok(token)
  assert.equal(verifySessionToken(token, now + 1000, env), true)
  revokeSessionToken(token, now + 1000)
  assert.equal(verifySessionToken(token, now + 2000, env), false)
  assert.equal(verifySessionToken(token, now + ADMIN_SESSION_TTL_MS + 1000, env), false)
})
