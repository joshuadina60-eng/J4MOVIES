import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { clientIp } from '@/lib/api'
import { DOWNLOAD_PROCESSING_UNAVAILABLE, downloadProcessingAvailable, limits } from '@/lib/config'
import { cancelJob, createJob, jobs, viewJob } from '@/lib/jobs'
import { catalogKeyFor } from '@/lib/media-rules'
import { resolveSource } from '@/lib/sources'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const fail = (message: string, status: number, extra: Record<string, string> = {}) =>
  NextResponse.json({ error: message }, { status, headers: { ...noStore, ...extra } })

const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const createSchema = z.object({
  id: z.coerce.number().int().min(1).max(999_999_999_999),
  type: z.enum(['movie', 'tv']).default('movie'),
  season: z.coerce.number().int().min(1).max(200).optional(),
  episode: z.coerce.number().int().min(1).max(5000).optional(),
})

export async function POST(request: NextRequest) {
  if (!downloadProcessingAvailable()) return fail(DOWNLOAD_PROCESSING_UNAVAILABLE, 501)

  const parsed = createSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) return fail('Invalid title id or episode.', 400)
  const { id, type, season, episode } = parsed.data
  const key = catalogKeyFor(id, type, season, episode)
  if (!key) return fail('TV downloads need a valid season and episode number.', 400)

  const limit = rateLimit(`download-create:${clientIp(request)}`, 12, 60_000)
  if (!limit.allowed) {
    return fail('Too many download requests. Please wait a moment.', 429, { 'Retry-After': String(limit.retryAfterSeconds) })
  }

  const resolved = await resolveSource(id, type, season, episode)
  if (!resolved) {
    return fail('This title or episode has no authorised direct video file configured on J4 MOVIES.', 404)
  }

  const created = await createJob(resolved.source, key)
  if (!created) {
    return fail('Another download is being prepared. Please wait and retry.', 429, { 'Retry-After': '15' })
  }

  return NextResponse.json(
    { ...viewJob(created.job), reused: created.reused, maxDownloadBytes: limits.maxDownloadBytes() },
    { headers: noStore },
  )
}

export async function GET(request: NextRequest) {
  const jobId = request.nextUrl.searchParams.get('job') || ''
  if (!JOB_ID.test(jobId)) return fail('Invalid download job id.', 400)

  const job = jobs.get(jobId)
  if (!job) return fail('This download job expired or could not be found.', 404)

  if (!request.nextUrl.searchParams.has('file')) {
    return NextResponse.json(viewJob(job), { headers: noStore })
  }

  if (job.status === 'failed' || job.status === 'cancelled') {
    return fail(job.error || 'The download could not be prepared.', 422)
  }
  if (job.status !== 'ready') return fail('The download is still being prepared.', 202)

  const info = await stat(job.file).catch(() => null)
  if (!info?.isFile()) return fail('The prepared download is no longer available.', 410)

  const asciiName = job.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Content-Length': String(info.size),
    'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(job.name)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  return new Response(Readable.toWeb(createReadStream(job.file)) as ReadableStream, { status: 200, headers })
}

export async function DELETE(request: NextRequest) {
  const jobId = request.nextUrl.searchParams.get('job') || ''
  if (!JOB_ID.test(jobId)) return fail('Invalid download job id.', 400)
  const cancelled = await cancelJob(jobId)
  if (!cancelled) return fail('This download job expired or could not be found.', 404)
  return NextResponse.json({ ok: true }, { headers: noStore })
}
