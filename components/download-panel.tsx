'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DownloadIcon, LoaderCircleIcon, RefreshCwIcon, XIcon } from 'lucide-react'

type Props = {
  movie?: number
  mediaType?: 'movie' | 'tv'
  season?: number
  episode?: number
  compact?: boolean
  autoStart?: boolean
}

type DownloadMetadata = {
  container?: string
  duration?: number | null
  size?: number | null
  video?: { codec?: string; width?: number; height?: number } | null
  audio?: string[]
  subtitles?: number
  remote?: boolean
}

type DownloadInfo = {
  available: boolean
  direct?: boolean
  directUrl?: string
  title: string
  year: number
  metadata: DownloadMetadata
  playable: boolean | null
  playableReason: string | null
  processing: string
}

type JobPhase = 'queued' | 'downloading' | 'probing' | 'processing' | 'finalizing' | 'done'

type JobView = {
  id: string
  status: 'processing' | 'ready' | 'failed' | 'cancelled'
  phase: JobPhase
  percent: number
  name: string
  error: string | null
  bytesReceived: number
  bytesTotal: number | null
  size: number | null
}

/** FFprobe reports format lists such as "mov,mp4,m4a,3gp,3g2,mj2"; show the real container. */
function containerLabel(container: string | undefined): string {
  const parts = (container || '')
    .toLowerCase()
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length === 0) return 'Unknown'
  const preferred = ['mp4', 'webm', 'mov', 'ogg', 'm4v', 'ogv'].find((name) => parts.includes(name))
  return (preferred || parts[0]).toUpperCase()
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Unknown'
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

function phaseLabel(job: JobView): string {
  switch (job.phase) {
    case 'queued':
    case 'probing':
      return 'Scanning the movie…'
    case 'downloading':
      return job.bytesTotal
        ? `Fetching the movie from the library… ${Math.min(100, Math.round((job.bytesReceived / job.bytesTotal) * 100))}%`
        : `Fetching the movie from the library… ${formatBytes(job.bytesReceived)}`
    case 'processing':
      return `Preparing your download… ${job.percent}%`
    case 'finalizing':
      return 'Finishing your download…'
    default:
      return job.status === 'ready' ? 'Your download is starting…' : 'Preparing…'
  }
}

function triggerBrowserSave(url: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = ''
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

const pill =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
const pillSolid = `${pill} bg-primary text-primary-foreground hover:brightness-110`
const pillOutline = `${pill} border border-border bg-white/5 text-foreground hover:bg-white/10`

export function DownloadPanel({
  movie,
  mediaType = 'movie',
  season,
  episode,
  compact = false,
  autoStart = false,
}: Props) {
  const [info, setInfo] = useState<DownloadInfo | null>(null)
  const [infoError, setInfoError] = useState('')
  const [infoLoading, setInfoLoading] = useState(false)
  const [job, setJob] = useState<JobView | null>(null)
  const [starting, setStarting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [error, setError] = useState('')
  const [readyUrl, setReadyUrl] = useState('')
  const requestRef = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  const autoStartedRef = useRef('')
  const autoSavedRef = useRef('')

  const query = useMemo(() => {
    if (!movie) return ''
    const params = new URLSearchParams({ id: String(movie), type: mediaType })
    if (mediaType === 'tv') {
      params.set('season', String(season || 1))
      params.set('episode', String(episode || 1))
    }
    return params.toString()
  }, [movie, mediaType, season, episode])

  const deliver = useCallback((jobId: string) => {
    const url = `/api/download/job?job=${encodeURIComponent(jobId)}&file=1`
    setReadyUrl(url)
    setStarting(false)
    busyRef.current = false
    if (autoSavedRef.current === jobId) return
    autoSavedRef.current = jobId
    // The file response is an attachment, so clicking this anchor starts a
    // normal browser download without exposing how the file was prepared.
    triggerBrowserSave(url)
  }, [])

  useEffect(() => {
    requestRef.current?.abort()
    busyRef.current = false
    autoStartedRef.current = ''
    autoSavedRef.current = ''
    setInfo(null)
    setInfoError('')
    setInfoLoading(false)
    setJob(null)
    setError('')
    setCancelled(false)
    setReadyUrl('')
    setStarting(false)
    if (!query) return

    const controller = new AbortController()
    requestRef.current = controller
    setInfoLoading(true)
    fetch(`/api/download/info?${query}`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body?.error || 'This title is not ready to download yet.')
        setInfo(body as DownloadInfo)
      })
      .catch((reason) => {
        if (controller.signal.aborted) return
        setInfoError(reason instanceof Error ? reason.message : 'This title is not ready to download yet.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setInfoLoading(false)
      })
    return () => controller.abort()
  }, [query])

  useEffect(() => () => requestRef.current?.abort(), [])

  const pollJob = useCallback(
    async (jobId: string, signal: AbortSignal) => {
      while (!signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 1200))
        if (signal.aborted) return
        const response = await fetch(`/api/download/job?job=${encodeURIComponent(jobId)}`, {
          cache: 'no-store',
          signal,
        })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body?.error || 'The download expired. Please try again.')
        const next = body as JobView
        setJob(next)
        if (next.status === 'ready') {
          deliver(jobId)
          return
        }
        if (next.status === 'cancelled') {
          setStarting(false)
          busyRef.current = false
          return
        }
        if (next.status === 'failed') throw new Error(next.error || 'The movie could not be prepared.')
      }
    },
    [deliver],
  )

  const start = useCallback(async () => {
    if (!query || !info || busyRef.current) return
    if (info.direct && info.directUrl) {
      busyRef.current = true
      setStarting(true)
      setError('')
      setCancelled(false)
      setJob(null)
      setReadyUrl('')
      try {
        // Confirm the authorised file is actually available before saving it,
        // so a failed request is reported instead of pretending it started.
        const response = await fetch(info.directUrl, { cache: 'no-store' })
        if (!response.ok) {
          const body = await response.json().catch(() => ({}))
          throw new Error(body?.error || 'The authorised file could not be downloaded.')
        }
        await response.body?.cancel().catch(() => {})
        setReadyUrl(info.directUrl)
        setStarting(false)
        busyRef.current = false
        if (autoSavedRef.current !== 'direct') {
          autoSavedRef.current = 'direct'
          triggerBrowserSave(info.directUrl)
        }
      } catch (reason) {
        setStarting(false)
        busyRef.current = false
        setError(reason instanceof Error ? reason.message : 'Download failed.')
      }
      return
    }
    busyRef.current = true
    const controller = new AbortController()
    requestRef.current?.abort()
    requestRef.current = controller
    setStarting(true)
    setError('')
    setCancelled(false)
    setReadyUrl('')
    setJob(null)
    autoSavedRef.current = ''
    try {
      const response = await fetch(`/api/download/job?${query}`, {
        method: 'POST',
        cache: 'no-store',
        signal: controller.signal,
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || 'Could not start the download.')
      const created = body as JobView
      setJob(created)
      if (created.status === 'ready') {
        deliver(created.id)
        return
      }
      await pollJob(created.id, controller.signal)
    } catch (reason) {
      if (controller.signal.aborted) return
      setError(reason instanceof Error ? reason.message : 'Download failed.')
      setStarting(false)
      busyRef.current = false
    }
  }, [query, info, pollJob, deliver])

  useEffect(() => {
    if (!autoStart || !query || !info || infoError || infoLoading) return
    if (autoStartedRef.current === query) return
    autoStartedRef.current = query
    void start()
  }, [autoStart, query, info, infoError, infoLoading, start])

  async function cancel() {
    const id = job?.id
    requestRef.current?.abort()
    setStarting(false)
    busyRef.current = false
    if (!id) return
    setCancelling(true)
    try {
      await fetch(`/api/download/job?job=${encodeURIComponent(id)}`, { method: 'DELETE', cache: 'no-store' })
    } catch {
      // The job expires on its own if cancellation cannot reach the server.
    } finally {
      setCancelling(false)
      setJob(null)
      setCancelled(true)
    }
  }

  const percent = job?.status === 'ready' ? 100 : job?.status === 'processing' ? job.percent : null
  const saved = Boolean(readyUrl) && !starting
  const statusText = cancelled
    ? 'Download cancelled.'
    : error
      ? 'Download failed.'
      : saved
        ? 'Download started. If it did not begin automatically, tap Save file.'
        : job
          ? phaseLabel(job)
          : info
            ? 'Ready to download.'
            : infoError
              ? 'Download unavailable.'
              : infoLoading
                ? 'Checking this title…'
                : ''

  const video = info?.metadata?.video
  const readyName = job?.name || `${info?.title || 'J4 MOVIES'}.mp4`
  const downloadLabel = mediaType === 'tv' ? 'Download episode' : 'Download movie'

  return (
    <section
      className={compact ? 'mt-5 rounded-xl border border-border bg-card p-4' : 'mt-6 space-y-3 rounded-xl border border-border bg-card p-4 sm:p-6'}
      aria-label="Download"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            {info ? `Download ${info.title}` : 'Download'}
            {info?.year ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">({info.year})</span> : null}
          </h3>
          <p className="text-xs text-muted-foreground">
            Tap once. J4 MOVIES scans the movie, prepares the watermarked file, and your browser download starts
            automatically.
          </p>
        </div>
        <span className="text-xs text-muted-foreground">
          {!movie ? 'No title selected' : info ? 'Available' : infoError ? 'Unavailable' : 'Checking'}
        </span>
      </div>

      {!movie ? (
        <p className="text-sm text-muted-foreground">Open a film or episode page and choose Download to start a download.</p>
      ) : (
        <>
          {info && (
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
              <div className="min-w-0">
                Format<strong className="block text-foreground">MP4 output</strong>
              </div>
              <div className="min-w-0">
                Source
                <strong className="block truncate text-foreground">
                  {containerLabel(info.metadata.container)}
                </strong>
              </div>
              <div className="min-w-0">
                Resolution
                <strong className="block text-foreground">
                  {video?.width && video?.height ? `${video.width}×${video.height}` : info.metadata.remote ? 'Scanned on download' : 'Unknown'}
                </strong>
              </div>
              <div className="min-w-0">
                Size<strong className="block text-foreground">{formatBytes(info.metadata.size)}</strong>
              </div>
            </div>
          )}

          {percent !== null && (
            <progress
              className="h-2 w-full accent-primary"
              max={100}
              value={percent}
              aria-label="Download progress"
              aria-valuetext={`${percent}%`}
            />
          )}

          {statusText && (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {statusText}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {infoError && !error && (
            <p role="alert" className="text-sm text-muted-foreground">
              {infoError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {!saved && (
              <button type="button" onClick={start} disabled={!info || starting} className={pillSolid}>
                {starting ? (
                  <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />
                ) : error ? (
                  <RefreshCwIcon aria-hidden="true" className="size-4" />
                ) : (
                  <DownloadIcon aria-hidden="true" className="size-4" />
                )}
                {starting
                  ? `Downloading${percent === null ? '…' : ` ${percent}%`}`
                  : error
                    ? 'Try again'
                    : info
                      ? downloadLabel
                      : infoError
                        ? 'Not available'
                        : 'Checking…'}
              </button>
            )}

            {starting && job && (
              <button type="button" onClick={cancel} disabled={cancelling} className={pillOutline}>
                <XIcon aria-hidden="true" className="size-4" />
                {cancelling ? 'Cancelling…' : 'Cancel'}
              </button>
            )}

            {saved && (
              <>
                <a href={readyUrl} download={readyName} className={pillSolid}>
                  <DownloadIcon aria-hidden="true" className="size-4" />
                  Save file
                </a>
                <button type="button" onClick={() => triggerBrowserSave(readyUrl)} className={pillOutline}>
                  <DownloadIcon aria-hidden="true" className="size-4" />
                  Download again
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  )
}
