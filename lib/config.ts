import { VIDEO_EXTENSIONS } from './media-rules'

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

const DEFAULT_MAX_BYTES = 800_000_000

export function isServerless(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
}

export function blobStorageConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
}

/**
 * Where uploaded media and the source catalog live. Vercel Blob is used when a
 * read-write token is present (Vercel and any host with the integration), so
 * J4_MEDIA_STORAGE=local can force disk storage on a Node host.
 */
export function mediaBackend(): 'blob' | 'local' {
  const override = (process.env.J4_MEDIA_STORAGE || '').trim().toLowerCase()
  if (override === 'blob') return 'blob'
  if (override === 'local') return 'local'
  return blobStorageConfigured() ? 'blob' : 'local'
}

export function useBlobStorage(): boolean {
  return mediaBackend() === 'blob'
}

export const MEDIA_MANAGEMENT_UNAVAILABLE =
  'Media uploads, source registration and removal are not available on this deployment. ' +
  'Connect Vercel Blob (BLOB_READ_WRITE_TOKEN) to store media on serverless hosts, or deploy to a Node server ' +
  'with disk access such as Render or Docker (see DEPLOYMENT.md).'

export const DOWNLOAD_PROCESSING_UNAVAILABLE =
  'Preparing watermarked MP4 downloads needs FFmpeg on a persistent Node server. ' +
  'Deploy the app to a Node host such as Render or Docker (see DEPLOYMENT.md).'

/** Vercel Blob storage or a Node disk can hold media; FFmpeg downloads additionally need the Node binary. */
export function mediaManagementAvailable(): boolean {
  return useBlobStorage() || !isServerless()
}

export function downloadProcessingAvailable(): boolean {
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
