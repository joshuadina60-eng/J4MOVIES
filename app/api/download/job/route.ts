import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { NextRequest, NextResponse } from 'next/server'
import { Readable } from 'node:stream'
import { getSource } from '@/lib/catalog'
import { createJob, jobs } from '@/lib/jobs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const id = Number(request.nextUrl.searchParams.get('id') || request.nextUrl.searchParams.get('movie'))
  const type = request.nextUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(request.nextUrl.searchParams.get('season'))
  const episode = Number(request.nextUrl.searchParams.get('episode'))
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid movie ID.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }
  const source = await getSource(id, type, season, episode)
  if (!source) {
    return NextResponse.json({ error: 'This title or episode has no authorised direct video file configured on J4 MOVIES.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  }
  const job = await createJob(source)
  if (!job) {
    return NextResponse.json({ error: 'Another watermark download is being prepared. Please wait and retry.' }, { status: 429, headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ job: job.id, status: job.status, percent: job.percent }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(request: NextRequest) {
  const jobId = request.nextUrl.searchParams.get('job') || ''
  const download = request.nextUrl.searchParams.has('file')
  const job = jobs.get(jobId)
  if (!job) {
    return NextResponse.json({ error: 'This download job expired or could not be found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!download) {
    return NextResponse.json({
      status: job.status,
      percent: job.percent,
      name: job.name,
      size: job.size,
      error: job.error,
    }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (job.status !== 'ready') {
    return NextResponse.json({ error: job.status === 'failed' ? (job.error || 'The watermark download failed.') : 'The watermark download is still being prepared.' }, { status: job.status === 'failed' ? 422 : 202, headers: { 'Cache-Control': 'no-store' } })
  }
  const info = await stat(job.file).catch(() => null)
  if (!info?.isFile()) {
    return NextResponse.json({ error: 'The prepared download is no longer available.' }, { status: 410, headers: { 'Cache-Control': 'no-store' } })
  }
  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Content-Length': String(info.size),
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(job.name)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  return new Response(Readable.toWeb(createReadStream(job.file)) as ReadableStream, { status: 200, headers })
}
