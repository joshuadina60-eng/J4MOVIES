'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DownloadIcon, LoaderCircleIcon, XIcon } from 'lucide-react'

type Props = {
  movie?: number
  mediaType?: 'movie' | 'tv'
  season?: number
  episode?: number
  compact?: boolean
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

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Unknown'
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

function phaseLabel(job: JobView): string {
  switch (job.phase) {
    case 'queued':
      return 'Queued…'
    case 'downloading':
      return job.bytesTotal
        ? `Downloading source… ${Math.min(100, Math.round((job.bytesReceived / job.bytesTotal) * 100))}%`
        : `Downloading source… ${formatBytes(job.bytesReceived)}`
    case 'probing':
      return 'Inspecting media with FFprobe…'
    case 'processing':
      return `Encoding compatible MP4… ${job.percent}%`
    case 'finalizing':
      return 'Verifying the prepared MP4…'
    default:
      return job.status === 'ready' ? 'Your file is ready.' : 'Preparing…'
  }
}

const pill =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
const pillSolid = `${pill} bg-primary text-primary-foreground hover:brightness-110`
const pillOutline = `${pill} border border-border bg-white/5 text-foreground hover:bg-white/10`

export function DownloadPanel({ movie, mediaType = 'movie', season, episode, compact = false }: Props) {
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

  const query = useMemo(() => {
    if (!movie) return ''
    const params = new URLSearchParams({ id: String(movie), type: mediaType })
    if (mediaType === 'tv') {
      params.set('season', String(season || 1))
      params.set('episode', String(episode || 1))
    }
    return params.toString()
  }, [movie, mediaType, season, episode])

  useEffect(() => {
    requestRef.current?.abort()
    setInfo(null)
    setInfoError('')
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
        if (!response.ok) throw new Error(body?.error || 'Download is unavailable for this title.')
        setInfo(body as DownloadInfo)
      })
      .catch((reason) => {
        if (controller.signal.aborted) return
        setInfoError(reason instanceof Error ? reason.message : 'Download is unavailable for this title.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setInfoLoading(false)
      })
    return () => controller.abort()
  }, [query])

  useEffect(() => () => requestRef.current?.abort(), [])

  const pollJob = useCallback(async (jobId: string, signal: AbortSignal) => {
    while (!signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      if (signal.aborted) return
      const response = await fetch(`/api/download/job?job=${encodeURIComponent(jobId)}`, { cache: 'no-store', signal })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || 'The download job expired. Please start again.')
      const next = body as JobView
      setJob(next)
      if (next.status === 'ready') {
        setReadyUrl(`/api/download/job?job=${encodeURIComponent(jobId)}&file=1`)
        setStarting(false)
        return
      }
      if (next.status === 'cancelled') {
        setStarting(false)
        return
      }
      if (next.status === 'failed') throw new Error(next.error || 'Processing failed.')
    }
  }, [])

  async function start() {
    if (!query || !info || starting) return
    const controller = new AbortController()
    requestRef.current?.abort()
    requestRef.current = controller
    setStarting(true)
    setError('')
    setCancelled(false)
    setReadyUrl('')
    setJob(null)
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
        setReadyUrl(`/api/download/job?job=${encodeURIComponent(created.id)}&file=1`)
        setStarting(false)
        return
      }
      await pollJob(created.id, controller.signal)
    } catch (reason) {
      if (controller.signal.aborted) return
      setError(reason instanceof Error ? reason.message : 'Download failed.')
      setStarting(false)
    }
  }

  async function cancel() {
    const id = job?.id
    requestRef.current?.abort()
    setStarting(false)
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
  const statusText = cancelled
    ? 'Download cancelled.'
    : error
      ? 'Download failed.'
      : job
        ? phaseLabel(job)
        : info
          ? 'Authorised source available.'
          : infoError
            ? 'Download unavailable.'
            : infoLoading
              ? 'Checking for an authorised file…'
              : ''

  const filename = job?.name || `${info?.title || 'J4 MOVIES'}.mp4`
  const video = info?.metadata?.video

  return (
    <section
      className={compact ? 'mt-5 rounded-xl border border-border bg-card p-4' : 'mt-8 space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6'}
      aria-label="Smart download"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Smart Download</h3>
          <p className="text-xs text-muted-foreground">
            Only administrator-approved, rights-cleared files can be prepared for download.
          </p>
        </div>
        <span className="text-xs text-muted-foreground">
          {!movie ? 'No title selected' : info ? 'Available' : infoError ? 'Unavailable' : 'Checking'}
        </span>
      </div>

      {!movie ? (
        <p className="text-sm text-muted-foreground">Open a film or episode page and choose Download to prepare a file.</p>
      ) : (
        <>
          {info && (
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
              <div>
                Format<strong className="block text-foreground">MP4 output</strong>
              </div>
              <div>
                Source<strong className="block text-foreground">{info.metadata.container || 'Unknown'}</strong>
              </div>
              <div>
                Resolution
                <strong className="block text-foreground">
                  {video?.width && video?.height ? `${video.width}×${video.height}` : info.metadata.remote ? 'Probed on download' : 'Unknown'}
                </strong>
              </div>
              <div>
                Size<strong className="block text-foreground">{formatBytes(info.metadata.size)}</strong>
              </div>
            </div>
          )}

          {info && video && (
            <p className="text-xs text-muted-foreground">
              Video: {video.codec || 'unknown'} · Audio tracks: {info.metadata.audio?.length || 0} · Subtitle tracks:{' '}
              {info.metadata.subtitles || 0}
            </p>
          )}

          {info?.playable === false && (
            <p className="rounded-lg border border-border bg-background/60 p-3 text-xs text-muted-foreground">
              {info.playableReason || 'This file may not play directly in your browser.'} Prepare a compatible MP4 to
              download and play it.
            </p>
          )}

          {percent !== null && (
            <progress
              className="h-2 w-full accent-primary"
              max={100}
              value={percent}
              aria-label="Download preparation progress"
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

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={start} disabled={!info || starting} className={pillSolid}>
              {starting ? <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" /> : <DownloadIcon aria-hidden="true" className="size-4" />}
              {starting ? `Preparing${percent === null ? '…' : ` ${percent}%`}` : info ? 'Prepare authorised file' : 'Not available'}
            </button>

            {starting && job && (
              <button type="button" onClick={cancel} disabled={cancelling} className={pillOutline}>
                <XIcon aria-hidden="true" className="size-4" />
                {cancelling ? 'Cancelling…' : 'Cancel'}
              </button>
            )}

            {readyUrl && !starting && (
              <a href={readyUrl} download={filename} className={pillSolid}>
                <DownloadIcon aria-hidden="true" className="size-4" />
                Save file
              </a>
            )}
          </div>
        </>
      )}
    </section>
  )
}
