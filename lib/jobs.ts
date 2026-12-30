import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { access, constants, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { inputFor, mediaRoot, type CatalogSource } from '@/lib/catalog'
import { limits } from '@/lib/config'
import { extensionOf, sanitizeFilename } from '@/lib/media-rules'
import { probeLocalFile, type MediaProbe } from '@/lib/probe'

/**
 * In-process download/transcode queue for a persistent Node server. Jobs run
 * one at a time (J4_MAX_CONCURRENT_JOBS), stream progress from FFmpeg, retry
 * remote fetches, and delete their temporary files when they expire or are
 * cancelled. It is intentionally not used on serverless platforms.
 */

export type JobStatus = 'processing' | 'ready' | 'failed' | 'cancelled'
export type JobPhase = 'queued' | 'downloading' | 'probing' | 'processing' | 'finalizing' | 'done'

export type Job = {
  id: string
  key: string
  name: string
  file: string
  status: JobStatus
  phase: JobPhase
  percent: number
  bytesReceived: number
  bytesTotal: number | null
  size: number | null
  error: string | null
  attempts: number
  createdAt: number
  expiresAt: number | null
  proc?: ChildProcess
  abort?: AbortController
}

export type JobView = Pick<
  Job,
  'id' | 'status' | 'phase' | 'percent' | 'name' | 'error' | 'bytesReceived' | 'bytesTotal' | 'size' | 'attempts'
>

const store = globalThis as unknown as { j4Jobs?: Map<string, Job> }
export const jobs = (store.j4Jobs ??= new Map<string, Job>())

const REMOTE_ATTEMPTS = 3
const REMOTE_TIMEOUT_MS = 10 * 60 * 1000
const FAILED_JOB_TTL_MS = 10 * 60 * 1000
const CANCELLED_JOB_TTL_MS = 60 * 1000

class JobError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JobError'
  }
}

const watermarkPath = () => path.join(process.cwd(), 'public', 'watermark.png')
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function viewJob(job: Job): JobView {
  return {
    id: job.id,
    status: job.status,
    phase: job.phase,
    percent: job.percent,
    name: job.name,
    error: job.error,
    bytesReceived: job.bytesReceived,
    bytesTotal: job.bytesTotal,
    size: job.size,
    attempts: job.attempts,
  }
}

function pruneJobs(now: number): void {
  for (const job of jobs.values()) {
    if (job.status === 'processing') continue
    if (job.expiresAt !== null && job.expiresAt <= now) {
      jobs.delete(job.id)
      void rm(job.file, { force: true }).catch(() => {})
    }
  }
}

export function pruneExpiredJobs(now: number = Date.now()): void {
  pruneJobs(now)
}

export async function createJob(
  source: CatalogSource,
  key: string,
): Promise<{ job: Job; reused: boolean } | null> {
  const now = Date.now()
  pruneJobs(now)

  for (const job of jobs.values()) {
    if (job.status === 'processing' && job.key === key) return { job, reused: true }
  }
  const active = [...jobs.values()].filter((job) => job.status === 'processing').length
  if (active >= limits.maxConcurrentJobs()) return null

  const id = randomUUID()
  const job: Job = {
    id,
    key,
    name: `${sanitizeFilename(source.title)} (${source.year}).mp4`,
    file: path.join(tmpdir(), `j4-output-${id}.mp4`),
    status: 'processing',
    phase: 'queued',
    percent: 0,
    bytesReceived: 0,
    bytesTotal: null,
    size: null,
    error: null,
    attempts: 0,
    createdAt: now,
    expiresAt: null,
  }
  jobs.set(id, job)
  void runJob(job, source)
  return { job, reused: false }
}

export async function cancelJob(id: string): Promise<boolean> {
  const job = jobs.get(id)
  if (!job) return false
  if (job.status !== 'processing') return true
  job.status = 'cancelled'
  job.phase = 'done'
  job.error = 'Cancelled.'
  job.expiresAt = Date.now() + CANCELLED_JOB_TTL_MS
  job.abort?.abort()
  job.proc?.kill('SIGKILL')
  await rm(job.file, { force: true }).catch(() => {})
  return true
}

function assertProcessing(job: Job): void {
  if (job.status !== 'processing') throw new JobError('Cancelled.')
}

async function resolveLocalInput(src: string): Promise<string> {
  const candidate = inputFor(src)
  const root = await realpath(mediaRoot()).catch(() => mediaRoot())
  const resolved = await realpath(candidate).catch(() => null)
  if (!resolved || !resolved.startsWith(root + path.sep)) {
    throw new JobError('The authorised media file is missing from the server.')
  }
  return resolved
}

async function runJob(job: Job, source: CatalogSource): Promise<void> {
  let temporaryInput: string | null = null
  try {
    let input: string
    if (source.src.startsWith('/media/')) {
      input = await resolveLocalInput(source.src)
    } else {
      const extension = extensionOf(new URL(source.src).pathname) || '.mp4'
      temporaryInput = path.join(tmpdir(), `j4-input-${job.id}${extension}`)
      await downloadRemote(job, source.src, temporaryInput)
      input = temporaryInput
    }

    assertProcessing(job)
    job.phase = 'probing'
    job.percent = Math.max(job.percent, 32)
    const probe = await probeLocalFile(input)
    if (!probe.video || !probe.duration) {
      throw new JobError('The source file does not contain a playable video stream.')
    }

    const watermark = process.env.J4_DOWNLOAD_WATERMARK !== '0'
    if (watermark) {
      const hasWatermark = await access(watermarkPath(), constants.R_OK).then(() => true, () => false)
      if (!hasWatermark) throw new JobError('The watermark asset is missing on the server (public/watermark.png).')
    }

    assertProcessing(job)
    job.phase = 'processing'
    job.percent = Math.max(job.percent, 35)
    await runFfmpeg(job, buildFfmpegArgs({ input, output: job.file, probe, watermark }), probe.duration)

    assertProcessing(job)
    job.phase = 'finalizing'
    job.percent = Math.max(job.percent, 98)
    const output = await probeLocalFile(job.file)
    if (!output.video || !output.duration || output.size <= 0) {
      throw new JobError('The prepared MP4 failed verification.')
    }

    job.size = output.size
    job.bytesReceived = output.size
    job.percent = 100
    job.phase = 'done'
    job.status = 'ready'
    job.expiresAt = Date.now() + limits.jobTtlMs()
  } catch (error) {
    if (job.status === 'cancelled') return
    job.status = 'failed'
    job.phase = 'done'
    job.error = error instanceof JobError ? error.message : 'The authorised file could not be prepared.'
    job.expiresAt = Date.now() + FAILED_JOB_TTL_MS
    await rm(job.file, { force: true }).catch(() => {})
    if (!(error instanceof JobError)) console.error('[J4] Download job failed:', error)
  } finally {
    job.proc = undefined
    if (temporaryInput) await rm(temporaryInput, { force: true }).catch(() => {})
  }
}

async function downloadRemote(job: Job, url: string, destination: string): Promise<void> {
  const maxBytes = limits.maxDownloadBytes()

  for (let attempt = 1; attempt <= REMOTE_ATTEMPTS; attempt++) {
    assertProcessing(job)
    job.attempts = attempt
    job.phase = 'downloading'
    const controller = new AbortController()
    job.abort = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REMOTE_TIMEOUT_MS)])

    try {
      const upstream = await fetch(url, {
        redirect: 'error',
        cache: 'no-store',
        signal,
        headers: { Accept: 'video/*,application/octet-stream;q=0.5' },
      })
      if (!upstream.ok || !upstream.body) {
        const retryable = upstream.status >= 500 || upstream.status === 408 || upstream.status === 429
        throw Object.assign(new Error(`The authorised source responded with HTTP ${upstream.status}.`), { retryable })
      }
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase()
      if (contentType.includes('text/html') || contentType.includes('application/json') || contentType.includes('text/plain')) {
        throw new JobError('The authorised source did not return a video file.')
      }
      const declared = Number(upstream.headers.get('content-length') || 0)
      if (Number.isFinite(declared) && declared > maxBytes) {
        throw new JobError('This title exceeds the configured download size limit.')
      }
      job.bytesTotal = Number.isFinite(declared) && declared > 0 ? declared : null
      job.bytesReceived = 0
      job.percent = 2

      let received = 0
      const limiter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length
          if (received > maxBytes) {
            callback(new JobError('This title exceeds the configured download size limit.'))
            return
          }
          job.bytesReceived = received
          if (job.bytesTotal) {
            job.percent = Math.min(30, Math.max(job.percent, Math.round(2 + (received / job.bytesTotal) * 28)))
          }
          callback(null, chunk)
        },
      })
      await pipeline(
        Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream),
        limiter,
        createWriteStream(destination, { flags: 'wx' }),
      )
      if (received <= 0) throw new JobError('The authorised source returned an empty file.')
      job.percent = Math.max(job.percent, 30)
      return
    } catch (error) {
      await rm(destination, { force: true }).catch(() => {})
      if (job.status === 'cancelled') return
      if (error instanceof JobError) throw error

      const retryable = (error as { retryable?: boolean }).retryable !== false
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
      console.error(
        `[J4] Source download attempt ${attempt} failed:`,
        error instanceof Error ? error.message : error,
      )
      if (!retryable || attempt >= REMOTE_ATTEMPTS) {
        throw new JobError(
          timedOut
            ? 'The authorised source timed out while downloading.'
            : 'The authorised source could not be downloaded. Check the host is reachable and allows direct downloads.',
        )
      }
      await sleep(1000 * attempt * attempt)
    } finally {
      job.abort = undefined
    }
  }
}

function runFfmpeg(job: Job, args: string[], duration: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    job.proc = proc
    let stderrTail = ''

    proc.stdout.on('data', (chunk: Buffer) => {
      const matches = [...String(chunk).matchAll(/out_time_us=(\d+)/g)]
      const last = matches.pop()
      if (!last) return
      const seconds = Number(last[1]) / 1e6
      const ratio = Math.min(1, Math.max(0, seconds / duration))
      job.percent = Math.min(98, Math.max(job.percent, Math.round(35 + ratio * 63)))
    })
    proc.stderr.on('data', (chunk: Buffer) => {
      stderrTail = `${stderrTail}${String(chunk)}`.slice(-4000)
    })
    proc.on('error', (error) => {
      reject(
        new JobError(
          (error as NodeJS.ErrnoException).code === 'ENOENT'
            ? 'FFmpeg is not installed on this server.'
            : 'FFmpeg could not start.',
        ),
      )
    })
    proc.on('close', (code, signal) => {
      job.proc = undefined
      if (job.status === 'cancelled') {
        reject(new JobError('Cancelled.'))
        return
      }
      if (code === 0) {
        resolve()
        return
      }
      console.error(`[J4] FFmpeg exited with code ${code} (signal ${signal}): ${stderrTail.trim().slice(-1200)}`)
      reject(new JobError('FFmpeg could not convert this file. The source may use an unsupported codec or be corrupt.'))
    })
  })
}

function canRemuxToMp4(probe: MediaProbe): boolean {
  const videoCodec = probe.video?.codec ?? ''
  if (!['h264', 'hevc', 'mpeg4', 'av1'].includes(videoCodec)) return false
  return probe.audio.every((codec) => codec === 'aac' || codec === 'mp3')
}

function buildFfmpegArgs({
  input,
  output,
  probe,
  watermark,
}: {
  input: string
  output: string
  probe: MediaProbe
  watermark: boolean
}): string[] {
  const args = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', input]

  if (watermark) {
    args.push('-i', watermarkPath())
    const width = Math.max(2, probe.video?.width ?? 1280)
    const filter =
      `[1:v]scale=${Math.max(1, Math.round(width * 0.12))}:-1,format=rgba,colorchannelmixer=aa=0.65[wm];` +
      '[0:v:0][wm]overlay=W-w-W*0.025:H*0.035,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p[v]'
    args.push(
      '-filter_complex', filter,
      '-map', '[v]',
      '-map', '0:a:0?',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
      '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
    )
  } else if (canRemuxToMp4(probe)) {
    args.push('-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy')
  } else {
    args.push(
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
    )
  }

  args.push('-sn', '-dn', '-map_metadata', '-1', '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', output)
  return args
}
