import { VIDEO_EXTENSIONS } from './media-rules'

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

const DEFAULT_MAX_BYTES = 800_000_000

export function isServerless(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
}

export const MEDIA_MANAGEMENT_UNAVAILABLE =
  'Media uploads, source registration and FFmpeg downloads need a persistent Node server with disk access. ' +
  'Deploy the app to a Node host such as Render or Docker (see DEPLOYMENT.md).'

/** Catalogue-only deployments (Vercel) still serve the TMDB catalogue and library playback of existing entries. */
export function mediaManagementAvailable(): boolean {
  return !isServerless()
}

export const limits = {
  maxUploadBytes: () => positiveInt(process.env.J4_MAX_UPLOAD_BYTES, DEFAULT_MAX_BYTES),
  maxDownloadBytes: () =>
    positiveInt(process.env.J4_MAX_DOWNLOAD_BYTES, positiveInt(process.env.J4_MAX_UPLOAD_BYTES, DEFAULT_MAX_BYTES)),
  maxConcurrentJobs: () => positiveInt(process.env.J4_MAX_CONCURRENT_JOBS, 1),
  jobTtlMs: () => positiveInt(process.env.J4_JOB_TTL_MS, 2 * 60 * 60 * 1000),
  videoExtensions: () => [...VIDEO_EXTENSIONS],
}

export function watchRegion(): string {
  const region = (process.env.J4_WATCH_REGION || 'NG').trim().toUpperCase()
  return /^[A-Z]{2}$/.test(region) ? region : 'NG'
}
