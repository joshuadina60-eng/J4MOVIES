/**
 * Pure media rules shared by the API routes, the download pipeline and the
 * test suite. This module must stay free of runtime imports so it can be
 * executed directly by `node --test` (type stripping).
 */

export const VIDEO_EXTENSIONS = ['.mp4', '.m4v', '.webm', '.mov', '.ogv'] as const
export const SUBTITLE_EXTENSIONS = ['.vtt', '.srt'] as const
export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'] as const

/** Catalogue keys at or above this value belong to admin-added titles that are not in TMDB. */
export const CUSTOM_MOVIE_ID_BASE = 9_000_000_001

export const MAX_SUBTITLE_TRACKS = 6
export const MAX_SUBTITLE_CHARS = 300_000
export const MAX_DESCRIPTION_CHARS = 2000

const VIDEO_CONTENT_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogv': 'video/ogg',
}

export const BLOB_MEDIA_PREFIX = 'j4/media/'
export const BLOB_POSTER_PREFIX = 'j4/posters/'
const PUBLIC_BLOB_HOST_SUFFIX = '.public.blob.vercel-storage.com'

/** A subtitle is either a remote/local file (`src`) or WebVTT text stored inline (`vtt`). */
export type SubtitleTrack = {
  label: string
  lang: string
  src?: string
  vtt?: string
}

/** A video file stored in the public Vercel Blob store. */
export type BlobMedia = {
  pathname: string
  url: string
  bytes?: number
  contentType?: string
}

/** Extra catalogue details supplied by administrators for uploaded titles. */
export type CatalogMeta = {
  description?: string
  poster?: string
  custom?: boolean
  addedAt?: string
}

export type CatalogSource = {
  title: string
  year: number
  rights: string
  src: string
  blob?: BlobMedia
  subtitles?: SubtitleTrack[]
  meta?: CatalogMeta
}

export type SourceOrigin = 'primary' | 'upload'

export type PickedSource<T> = { source: T; origin: SourceOrigin }

export type CatalogKey = {
  id: number
  mediaType: 'movie' | 'tv'
  season?: number
  episode?: number
}

export function extensionOf(filePath: string): string {
  const withoutQuery = filePath.split(/[?#]/)[0] ?? ''
  const base = withoutQuery.split(/[\\/]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(dot).toLowerCase() : ''
}

export function isAllowedVideoExtension(ext: string): boolean {
  return (VIDEO_EXTENSIONS as readonly string[]).includes(ext.toLowerCase())
}

export function videoContentType(filePath: string): string {
  return VIDEO_CONTENT_TYPES[extensionOf(filePath)] ?? 'application/octet-stream'
}

export function parseAllowedHosts(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase().replace(/\.$/, ''))
    .filter((host) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host))
}

export function isAllowedHost(hostname: string, allowedHosts: readonly string[]): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  return allowedHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
}

/** Only files inside the configured media directory can be addressed with /media/. */
export function safeMediaRelativePath(src: string): string | null {
  if (typeof src !== 'string' || !src.startsWith('/media/')) return null
  const relative = src.slice('/media/'.length)
  if (!relative || relative.length > 300) return null
  const parts = relative.split('/')
  if (parts.some((part) => !part || part === '.' || part === '..' || /[\\\0]/.test(part))) return null
  return relative
}

export function validateRemoteVideoUrl(raw: unknown, allowedHosts: readonly string[]): URL | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null
  if (!isAllowedHost(url.hostname, allowedHosts)) return null
  if (!isAllowedVideoExtension(extensionOf(url.pathname))) return null
  return url
}

/** Normalises subtitle text to WebVTT, rejecting oversized or binary content. */
export function normalizeVtt(input: unknown): string | null {
  if (typeof input !== 'string' || input.length === 0 || input.length > MAX_SUBTITLE_CHARS) return null
  if (input.includes('\u0000')) return null
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const body = text.startsWith('WEBVTT') ? text : srtToVtt(text)
  const trimmed = body.trim()
  if (!trimmed.startsWith('WEBVTT')) return null
  // A real subtitle file has at least one timed cue (00:00:01.000 --> 00:00:02.000).
  if (!/^\s*\d{1,2}:\d{2}:\d{2}\.\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}\.\d{3}/m.test(trimmed)) return null
  if (trimmed.length > MAX_SUBTITLE_CHARS) return null
  return `${trimmed}\n`
}

export function validateSubtitleTrack(value: unknown, allowedHosts: readonly string[]): SubtitleTrack | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 60) : ''
  const lang = typeof raw.lang === 'string' ? raw.lang.trim() : ''
  if (!label || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(lang)) return null

  if (raw.vtt !== undefined) {
    const vtt = normalizeVtt(raw.vtt)
    return vtt ? { label, lang, vtt } : null
  }

  const src = typeof raw.src === 'string' ? raw.src : ''
  const isSubtitleFile = (pathname: string) =>
    (SUBTITLE_EXTENSIONS as readonly string[]).includes(extensionOf(pathname))

  if (src.startsWith('/media/')) {
    const relative = safeMediaRelativePath(src)
    if (!relative || !isSubtitleFile(relative)) return null
    return { label, lang, src }
  }
  let url: URL
  try {
    url = new URL(src)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null
  if (!isAllowedHost(url.hostname, allowedHosts) || !isSubtitleFile(url.pathname)) return null
  return { label, lang, src: url.toString() }
}

export function isAllowedImageExtension(ext: string): boolean {
  return (IMAGE_EXTENSIONS as readonly string[]).includes(ext.toLowerCase())
}

/** Uploaded posters live in our public Blob store under j4/posters/ or on an allowed HTTPS host. */
export function isValidBlobPosterPathname(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith(BLOB_POSTER_PREFIX)) return false
  const name = value.slice(BLOB_POSTER_PREFIX.length)
  if (!/^[a-z0-9][a-z0-9-]{0,80}\.[a-z0-9]{2,5}$/.test(name)) return false
  return isAllowedImageExtension(extensionOf(name))
}

export function validatePosterUrl(raw: unknown, allowedHosts: readonly string[]): string | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null
  const url = parsePublicBlobUrl(raw)
  if (url) {
    if (!isValidBlobPosterPathname(url.pathname.slice(1))) return null
    return url.toString()
  }
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) return null
  if (!isAllowedHost(parsed.hostname, allowedHosts) || !isAllowedImageExtension(extensionOf(parsed.pathname))) return null
  return parsed.toString()
}

export function validateCatalogMeta(value: unknown, allowedHosts: readonly string[]): CatalogMeta | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const meta: CatalogMeta = {}
  if (typeof raw.description === 'string' && raw.description.trim()) {
    meta.description = raw.description.trim().slice(0, MAX_DESCRIPTION_CHARS)
  }
  const poster = validatePosterUrl(raw.poster, allowedHosts)
  if (poster) meta.poster = poster
  if (raw.custom === true) meta.custom = true
  if (typeof raw.addedAt === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(raw.addedAt)) meta.addedAt = raw.addedAt
  return Object.keys(meta).length > 0 ? meta : undefined
}

export function isCustomMovieId(id: number): boolean {
  return Number.isSafeInteger(id) && id >= CUSTOM_MOVIE_ID_BASE && id <= 999_999_999_999
}

/**
 * Source priority: the configured primary (authorised) source always wins.
 * Administrator uploads are only consulted when the primary system has no entry.
 */
export function pickSource<T>(
  primary: Record<string, T> | null | undefined,
  uploads: Record<string, T> | null | undefined,
  key: string,
): PickedSource<T> | null {
  if (!isValidCatalogKey(key)) return null
  const fromPrimary = primary && Object.prototype.hasOwnProperty.call(primary, key) ? primary[key] : undefined
  if (fromPrimary) return { source: fromPrimary, origin: 'primary' }
  const fromUpload = uploads && Object.prototype.hasOwnProperty.call(uploads, key) ? uploads[key] : undefined
  if (fromUpload) return { source: fromUpload, origin: 'upload' }
  return null
}

/** Only video files uploaded by this app's admin flow can be addressed in the Blob store. */
export function isValidBlobVideoPathname(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith(BLOB_MEDIA_PREFIX)) return false
  const name = value.slice(BLOB_MEDIA_PREFIX.length)
  if (!/^[a-z0-9][a-z0-9-]{0,80}\.[a-z0-9]{2,5}$/.test(name)) return false
  return isAllowedVideoExtension(extensionOf(name))
}

/** Public Vercel Blob URLs live on `<store>.public.blob.vercel-storage.com` and nothing else. */
export function parsePublicBlobUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) return null
  const host = url.hostname.toLowerCase()
  if (!host.endsWith(PUBLIC_BLOB_HOST_SUFFIX)) return null
  const store = host.slice(0, -PUBLIC_BLOB_HOST_SUFFIX.length)
  if (!/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(store)) return null
  return url
}

export function validateBlobMedia(value: unknown): BlobMedia | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (!isValidBlobVideoPathname(raw.pathname)) return null
  const url = parsePublicBlobUrl(raw.url)
  if (!url || url.pathname !== `/${raw.pathname}`) return null
  const bytes =
    Number.isSafeInteger(raw.bytes) && (raw.bytes as number) > 0 ? (raw.bytes as number) : undefined
  const contentType =
    typeof raw.contentType === 'string' && raw.contentType.startsWith('video/') && raw.contentType.length <= 100
      ? raw.contentType
      : undefined
  return {
    pathname: raw.pathname,
    url: url.toString(),
    ...(bytes ? { bytes } : {}),
    ...(contentType ? { contentType } : {}),
  }
}

export function catalogKeyFor(
  id: number,
  mediaType: 'movie' | 'tv' = 'movie',
  season?: number,
  episode?: number,
): string | null {
  if (!Number.isSafeInteger(id) || id < 1 || id > 999_999_999_999) return null
  if (mediaType === 'movie') return String(id)
  if (!Number.isSafeInteger(season) || (season as number) < 1 || (season as number) > 200) return null
  if (!Number.isSafeInteger(episode) || (episode as number) < 1 || (episode as number) > 5000) return null
  return `tv:${id}:${season}:${episode}`
}

export function isValidCatalogKey(key: string): boolean {
  if (/^\d{1,12}$/.test(key)) return Number(key) >= 1
  const match = /^tv:(\d{1,12}):(\d{1,3}):(\d{1,4})$/.exec(key)
  if (!match) return false
  const season = Number(match[2])
  const episode = Number(match[3])
  return Number(match[1]) >= 1 && season >= 1 && season <= 200 && episode >= 1 && episode <= 5000
}

export function validateCatalogEntry(value: unknown, allowedHosts: readonly string[]): CatalogSource | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.title !== 'string' || !raw.title.trim() || raw.title.length > 200) return null
  if (!Number.isInteger(raw.year) || (raw.year as number) < 1888 || (raw.year as number) > 2200) return null
  if (typeof raw.rights !== 'string' || !raw.rights.trim() || raw.rights.length > 500) return null
  if (typeof raw.src !== 'string' || raw.src.length > 2048) return null

  let src: string
  let blob: BlobMedia | undefined
  if (raw.blob !== undefined) {
    const validated = validateBlobMedia(raw.blob)
    if (!validated) return null
    blob = validated
    src = validated.url
  } else if (raw.src.startsWith('/media/')) {
    const relative = safeMediaRelativePath(raw.src)
    if (!relative || !isAllowedVideoExtension(extensionOf(relative))) return null
    src = raw.src
  } else {
    const url = validateRemoteVideoUrl(raw.src, allowedHosts)
    if (!url) return null
    src = url.toString()
  }

  let subtitles: SubtitleTrack[] | undefined
  if (Array.isArray(raw.subtitles)) {
    subtitles = raw.subtitles
      .map((track) => validateSubtitleTrack(track, allowedHosts))
      .filter((track): track is SubtitleTrack => Boolean(track))
      .slice(0, 20)
    if (subtitles.length === 0) subtitles = undefined
  }

  const meta = validateCatalogMeta(raw.meta, allowedHosts)

  return {
    title: raw.title.trim(),
    year: raw.year as number,
    rights: raw.rights.trim(),
    src,
    ...(blob ? { blob } : {}),
    ...(subtitles ? { subtitles } : {}),
    ...(meta ? { meta } : {}),
  }
}

/**
 * Primary-source manifest entries are operator-configured authorised files:
 * either an HTTPS direct file on an allowed host, or a file bundled with the
 * app under `public/media/` (addressed as `/media/<file>`). Blob records and
 * admin-upload metadata belong to the secondary upload registry and are
 * rejected here.
 */
export function validatePrimaryEntry(value: unknown, allowedHosts: readonly string[]): CatalogSource | null {
  if (value && typeof value === 'object' && ('blob' in value || (value as Record<string, unknown>).src === undefined)) {
    return null
  }
  const entry = validateCatalogEntry(value, allowedHosts)
  if (!entry || entry.blob) return null
  if (entry.src.startsWith('/media/')) {
    const relative = safeMediaRelativePath(entry.src)
    if (!relative || !isAllowedVideoExtension(extensionOf(relative))) return null
  } else if (!validateRemoteVideoUrl(entry.src, allowedHosts)) {
    return null
  }
  const { meta: _meta, ...primary } = entry
  return primary
}

export class ByteRangeError extends Error {
  readonly code: 'invalid' | 'unsatisfied'

  constructor(code: 'invalid' | 'unsatisfied') {
    super(code)
    this.name = 'ByteRangeError'
    this.code = code
  }
}

/** Parses a single-range `bytes=` header. Returns null when no header was sent. */
export function parseByteRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null
  if (!Number.isSafeInteger(size) || size <= 0) throw new ByteRangeError('unsatisfied')
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (!match[1] && !match[2])) throw new ByteRangeError('invalid')

  let start: number
  let end: number
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) throw new ByteRangeError('invalid')
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] ? Number(match[2]) : size - 1
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < 0) {
      throw new ByteRangeError('invalid')
    }
    end = Math.min(end, size - 1)
  }
  if (start >= size || start > end) throw new ByteRangeError('unsatisfied')
  return { start, end }
}

export function sanitizeFilename(input: string, fallback = 'J4 MOVIES'): string {
  const cleaned = input
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned.slice(0, 120) || fallback
}

/** Browsers can only render WebVTT in <track>; SRT must be converted first. */
export function srtToVtt(input: string): string {
  const body = input
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
  return `WEBVTT\n\n${body.replace(/^WEBVTT[^\n]*\n+/i, '')}`
}

const BROWSER_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1'])
const BROWSER_AUDIO_CODECS = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac'])
const BROWSER_CONTAINERS = new Set(['mp4', 'mov', 'webm', 'ogg'])

export function assessPlayability(input: {
  container: string
  videoCodec: string | null
  audioCodecs: string[]
}): { playable: boolean; reason?: string } {
  const containers = input.container.toLowerCase().split(',').map((value) => value.trim())
  if (!containers.some((value) => BROWSER_CONTAINERS.has(value))) {
    return { playable: false, reason: `The ${input.container || 'unknown'} container is not playable in browsers.` }
  }
  if (!input.videoCodec) return { playable: false, reason: 'No video stream was found.' }
  if (!BROWSER_VIDEO_CODECS.has(input.videoCodec)) {
    return { playable: false, reason: `The ${input.videoCodec} video codec is not playable in browsers.` }
  }
  const unsupportedAudio = input.audioCodecs.find((codec) => !BROWSER_AUDIO_CODECS.has(codec))
  if (unsupportedAudio) {
    return { playable: false, reason: `The ${unsupportedAudio} audio codec is not playable in browsers.` }
  }
  return { playable: true }
}
