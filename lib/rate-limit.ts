/**
 * Small in-process fixed-window rate limiter. It is best-effort: on
 * multi-instance or serverless hosting each instance keeps its own counters.
 * It exists to blunt brute-force and abuse attempts, not as a billing guard.
 */
type Window = { count: number; resetAt: number }

const store = globalThis as unknown as { j4RateLimit?: Map<string, Window> }
const buckets = (store.j4RateLimit ??= new Map<string, Window>())

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export function rateLimit(key: string, limit: number, windowMs: number, now: number = Date.now()): RateLimitResult {
  if (buckets.size > 5000) {
    for (const [bucketKey, window] of buckets) {
      if (window.resetAt <= now) buckets.delete(bucketKey)
    }
  }
  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSeconds: 0 }
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    }
  }
  existing.count += 1
  return { allowed: true, remaining: Math.max(0, limit - existing.count), retryAfterSeconds: 0 }
}

export function clearRateLimit(key?: string): void {
  if (key === undefined) buckets.clear()
  else buckets.delete(key)
}
