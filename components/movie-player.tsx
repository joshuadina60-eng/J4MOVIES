'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DownloadIcon,
  LoaderCircleIcon,
  PauseIcon,
  PictureInPicture2Icon,
  PlayIcon,
  RefreshCwIcon,
  SunIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react'
import { DownloadPanel } from '@/components/download-panel'

type MoviePlayerProps = {
  movieId: number
  movieTitle: string
  mediaType?: 'movie' | 'tv'
  season?: number
  episode?: number
}

type Subtitle = { label: string; lang: string; src: string }
type PlayerPayload = { url: string; subtitles?: Subtitle[]; title?: string }
type Phase = 'idle' | 'loading' | 'ready' | 'error'

const clock = (seconds: number) => {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

const MEDIA_ERROR_MESSAGES: Record<number, string> = {
  1: 'Playback was interrupted.',
  2: 'The connection dropped while loading this file.',
  3: 'This browser could not decode the video.',
  4: 'This file format or codec is not supported by this browser.',
}

const controlButton =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm text-foreground transition hover:border-primary/60 disabled:opacity-50'

export function MoviePlayer({
  movieId,
  movieTitle,
  mediaType = 'movie',
  season = 1,
  episode = 1,
}: MoviePlayerProps) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [source, setSource] = useState<PlayerPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paused, setPaused] = useState(true)
  const [waiting, setWaiting] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [rate, setRate] = useState(1)
  const [muted, setMuted] = useState(false)
  const [brightness, setBrightness] = useState(1)
  const [contrast, setContrast] = useState(1)
  const [subtitleIndex, setSubtitleIndex] = useState<number | 'off'>('off')
  const [fullscreen, setFullscreen] = useState(false)

  const shellRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const requestRef = useRef<AbortController | null>(null)

  const downloadHref = useMemo(() => {
    const params = new URLSearchParams({ movie: String(movieId) })
    if (mediaType === 'tv') {
      params.set('type', 'tv')
      params.set('season', String(season))
      params.set('episode', String(episode))
    }
    return `/downloads?${params.toString()}`
  }, [movieId, mediaType, season, episode])

  useEffect(() => {
    requestRef.current?.abort()
    setPhase('idle')
    setSource(null)
    setError(null)
    setPaused(true)
    setWaiting(false)
    setTime(0)
    setDuration(0)
    setSubtitleIndex('off')
  }, [movieId, mediaType, season, episode])

  useEffect(() => () => requestRef.current?.abort(), [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const tracks = video.textTracks
    for (let index = 0; index < tracks.length; index += 1) {
      tracks[index].mode = subtitleIndex !== 'off' && index === subtitleIndex ? 'showing' : 'disabled'
    }
  }, [subtitleIndex, source])

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const startPlayback = useCallback(async () => {
    const controller = new AbortController()
    requestRef.current?.abort()
    requestRef.current = controller
    setPhase('loading')
    setError(null)
    setSource(null)
    setWaiting(false)
    try {
      const params = new URLSearchParams()
      if (mediaType === 'tv') {
        params.set('type', 'tv')
        params.set('season', String(season))
        params.set('episode', String(episode))
      }
      const query = params.toString()
      const response = await fetch(`/api/player/${movieId}${query ? `?${query}` : ''}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      const data = (await response.json().catch(() => ({}))) as Partial<PlayerPayload> & { error?: string }
      if (!response.ok || !data.url) throw new Error(data.error || 'This title could not be loaded.')
      if (controller.signal.aborted) return
      const subtitles = data.subtitles ?? []
      setSource({ url: data.url, subtitles, title: data.title })
      setSubtitleIndex(subtitles.length > 0 ? 0 : 'off')
      setTime(0)
      setDuration(0)
      setPhase('ready')
    } catch (reason) {
      if (controller.signal.aborted) return
      setError(reason instanceof Error ? reason.message : 'This title could not be loaded.')
      setPhase('error')
    }
  }, [movieId, mediaType, season, episode])

  const togglePlayback = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      void video.play().catch(() => setError('Playback could not start. Tap the player to try again.'))
    } else {
      video.pause()
    }
  }, [])

  const seekBy = useCallback((delta: number) => {
    const video = videoRef.current
    if (!video) return
    const limit = Number.isFinite(video.duration) ? video.duration : duration
    video.currentTime = Math.max(0, Math.min(limit || 0, video.currentTime + delta))
  }, [duration])

  const changeVolume = useCallback((delta: number) => {
    const video = videoRef.current
    if (!video) return
    video.muted = false
    video.volume = Math.max(0, Math.min(1, video.volume + delta))
    setMuted(false)
  }, [])

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
    setMuted(video.muted)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const shell = shellRef.current
    if (!shell) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void shell.requestFullscreen?.()
  }, [])

  const togglePictureInPicture = useCallback(async () => {
    const video = videoRef.current
    if (!video || !document.pictureInPictureEnabled || typeof video.requestPictureInPicture !== 'function') return
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture()
      else await video.requestPictureInPicture()
    } catch {
      // Picture-in-picture is an optional enhancement; ignore refusals.
    }
  }, [])

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (target instanceof HTMLVideoElement) return
    if (target.closest('input, select, textarea, button, a')) return
    const actions: Record<string, () => void> = {
      ' ': togglePlayback,
      k: togglePlayback,
      f: toggleFullscreen,
      m: toggleMute,
      ArrowLeft: () => seekBy(-10),
      ArrowRight: () => seekBy(10),
      ArrowUp: () => changeVolume(0.1),
      ArrowDown: () => changeVolume(-0.1),
    }
    const action = actions[event.key]
    if (action) {
      event.preventDefault()
      action()
    }
  }

  function onVideoError() {
    const code = videoRef.current?.error?.code ?? 4
    setError(MEDIA_ERROR_MESSAGES[code] ?? 'This file could not be played.')
  }

  function applyRate(next: number) {
    setRate(next)
    if (videoRef.current) videoRef.current.playbackRate = next
  }

  return (
    <section id="watch" className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-8 sm:px-7 md:py-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-primary/20 pb-4">
        <div>
          <p className="text-[0.65rem] font-semibold tracking-[0.24em] text-primary uppercase">J4 MOVIES · CINEMA</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold sm:text-3xl">Now watching: {movieTitle}</h2>
        </div>
        {source && (
          <button
            type="button"
            onClick={() => {
              requestRef.current?.abort()
              setSource(null)
              setPhase('idle')
              setError(null)
              setWaiting(false)
              setPaused(true)
            }}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
          >
            Close player
          </button>
        )}
      </div>

      {source ? (
        <div className="mt-0">
          <div
            ref={shellRef}
            tabIndex={0}
            onKeyDown={onKeyDown}
            aria-label={`${movieTitle} player. Keyboard: space plays or pauses, arrow keys seek and change volume, F toggles fullscreen, M mutes.`}
            className="group relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-[0_28px_90px_-30px_rgba(0,0,0,.95)] ring-1 ring-primary/25 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <video
              key={source.url}
              ref={videoRef}
              src={source.url}
              className="size-full object-contain"
              controls
              autoPlay
              playsInline
              preload="metadata"
              style={{ filter: `brightness(${brightness}) contrast(${contrast})` }}
              onLoadedMetadata={(event) => {
                const video = event.currentTarget
                setDuration(Number.isFinite(video.duration) ? video.duration : 0)
                video.playbackRate = rate
                video.volume = 1
              }}
              onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
              onWaiting={() => setWaiting(true)}
              onPlaying={() => setWaiting(false)}
              onCanPlay={() => setWaiting(false)}
              onError={onVideoError}
            >
              {(source.subtitles ?? []).map((track) => (
                <track key={track.src} kind="subtitles" label={track.label} srcLang={track.lang} src={track.src} />
              ))}
            </video>

            {waiting && !error && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/40">
                <LoaderCircleIcon aria-hidden="true" className="size-10 animate-spin text-white" />
                <span className="sr-only">Buffering</span>
              </div>
            )}

            {error && (
              <div role="alert" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/90 px-6 text-center">
                <p className="max-w-md text-sm text-white/90">{error}</p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={startPlayback}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-bold tracking-wider text-primary-foreground uppercase"
                  >
                    <RefreshCwIcon aria-hidden="true" className="size-4" /> Retry playback
                  </button>
                  <a href={downloadHref} className="text-xs text-white/70 underline underline-offset-4">
                    Prepare a compatible MP4
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 rounded-xl border border-border bg-card p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <button type="button" className={controlButton} onClick={togglePlayback} aria-label={paused ? 'Play' : 'Pause'}>
                {paused ? <PlayIcon aria-hidden="true" className="size-4 fill-current" /> : <PauseIcon aria-hidden="true" className="size-4" />}
                {paused ? 'Play' : 'Pause'}
              </button>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {clock(time)} / {clock(duration)}
              </span>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Speed
                <select
                  aria-label="Playback speed"
                  value={rate}
                  onChange={(event) => applyRate(Number(event.target.value))}
                  className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                    <option key={value} value={value}>
                      {value}×
                    </option>
                  ))}
                </select>
              </label>
              {(source.subtitles ?? []).length > 0 && (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Subtitles
                  <select
                    aria-label="Subtitles"
                    value={subtitleIndex === 'off' ? 'off' : String(subtitleIndex)}
                    onChange={(event) => setSubtitleIndex(event.target.value === 'off' ? 'off' : Number(event.target.value))}
                    className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                  >
                    <option value="off">Off</option>
                    {(source.subtitles ?? []).map((track, index) => (
                      <option key={track.src} value={index}>
                        {track.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" className={controlButton} onClick={toggleMute} aria-pressed={muted} aria-label={muted ? 'Unmute' : 'Mute'}>
                {muted ? <VolumeXIcon aria-hidden="true" className="size-4" /> : <Volume2Icon aria-hidden="true" className="size-4" />}
                {muted ? 'Unmute' : 'Mute'}
              </button>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <SunIcon aria-hidden="true" className="size-4" />
                Brightness
                <input
                  aria-label="Picture brightness"
                  type="range"
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={brightness}
                  onChange={(event) => setBrightness(Number(event.target.value))}
                  className="w-20 accent-primary"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                Contrast
                <input
                  aria-label="Picture contrast"
                  type="range"
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={contrast}
                  onChange={(event) => setContrast(Number(event.target.value))}
                  className="w-20 accent-primary"
                />
              </label>
              <button type="button" className={controlButton} onClick={togglePictureInPicture} aria-label="Picture in picture">
                <PictureInPicture2Icon aria-hidden="true" className="size-4" />
                PiP
              </button>
              <button type="button" className={controlButton} onClick={toggleFullscreen} aria-pressed={fullscreen}>
                {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              </button>
              <a href={downloadHref} className={`${controlButton} border-primary/50`}>
                <DownloadIcon aria-hidden="true" className="size-4" />
                Download
              </a>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative flex min-h-[300px] flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border border-primary/20 bg-[radial-gradient(ellipse_at_center,rgba(120,75,35,.2),transparent_65%),#080807] px-5 py-12 text-center sm:min-h-[430px]">
          <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.025),transparent)]" />
          <div className="relative flex size-20 items-center justify-center rounded-full border border-primary/45 bg-primary/10 text-primary shadow-[0_0_45px_-12px_rgba(220,175,95,.35)]">
            {phase === 'loading' ? <LoaderCircleIcon aria-hidden="true" className="size-9 animate-spin" /> : <PlayIcon aria-hidden="true" className="size-9 fill-current" />}
          </div>
          <div className="relative">
            <p className="font-serif text-2xl font-semibold sm:text-3xl">
              {phase === 'loading' ? 'Preparing your screening' : 'Play from the J4 MOVIES library'}
            </p>
            <p className="mt-2 max-w-md text-sm text-white/55">
              Titles with a registered, rights-cleared file play here.
            </p>
          </div>
          {error && (
            <p role="alert" className="relative max-w-lg text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={startPlayback}
            disabled={phase === 'loading'}
            className="relative inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3 text-xs font-bold tracking-[.16em] text-primary-foreground uppercase shadow-lg transition hover:brightness-110 disabled:opacity-60"
          >
            {phase === 'loading' ? (
              <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />
            ) : phase === 'error' ? (
              <RefreshCwIcon aria-hidden="true" className="size-4" />
            ) : (
              <PlayIcon aria-hidden="true" className="size-4 fill-current" />
            )}
            {phase === 'loading' ? 'Connecting' : phase === 'error' ? 'Try again' : 'Watch'}
          </button>
        </div>
      )}

      <DownloadPanel movie={movieId} mediaType={mediaType} season={season} episode={episode} compact />
    </section>
  )
}
