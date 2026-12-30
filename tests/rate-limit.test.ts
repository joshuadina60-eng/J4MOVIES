import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearRateLimit, rateLimit } from '../lib/rate-limit.ts'
import { formatRuntime } from '../lib/format.ts'
import { searchVariants } from '../lib/search-variants.ts'

test('rateLimit allows requests up to the limit inside the window', () => {
  clearRateLimit()
  const now = 1_000_000
  for (let index = 0; index < 3; index += 1) {
    const result = rateLimit('test-key', 3, 1000, now + index)
    assert.equal(result.allowed, true)
  }
  const blocked = rateLimit('test-key', 3, 1000, now + 10)
  assert.equal(blocked.allowed, false)
  assert.equal(blocked.remaining, 0)
  assert.equal(blocked.retryAfterSeconds, 1)
  clearRateLimit('test-key')
})

test('rateLimit resets after the window and isolates keys', () => {
  clearRateLimit()
  const now = 2_000_000
  assert.equal(rateLimit('a', 1, 1000, now).allowed, true)
  assert.equal(rateLimit('a', 1, 1000, now + 10).allowed, false)
  assert.equal(rateLimit('b', 1, 1000, now + 10).allowed, true)
  assert.equal(rateLimit('a', 1, 1000, now + 1001).allowed, true)
  clearRateLimit()
})

test('formatRuntime renders hours and minutes', () => {
  assert.equal(formatRuntime(null), null)
  assert.equal(formatRuntime(0), null)
  assert.equal(formatRuntime(45), '45m')
  assert.equal(formatRuntime(60), '1h 00m')
  assert.equal(formatRuntime(142), '2h 22m')
})

test('searchVariants produces shorter fallback queries, never the original', () => {
  const variants = searchVariants('The Big Bang Theory')
  assert.ok(variants.length > 0)
  assert.ok(variants.length <= 6)
  assert.equal(variants.includes('The Big Bang Theory'), false)
  assert.deepEqual(variants.slice(0, 3), ['The Big Bang', 'The Big', 'The'])
  assert.deepEqual(searchVariants('Dune'), ['Dun'])
  assert.deepEqual(searchVariants('  '), [])
  const single = searchVariants('Interstellar')
  assert.ok(single.every((variant) => variant.length >= 3))
})
