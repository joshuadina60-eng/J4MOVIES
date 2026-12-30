'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DownloadIcon,
  LoaderCircleIcon,
  Maximize2Icon,
  Minimize2Icon,
  PauseIcon,
  PictureInPicture2Icon,
  PlayIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  RotateCwIcon,
  SunIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react'
import { CinemaWelcome } from '@/components/cinema-welcome'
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

type HudKind = 'volume' | 'brightness' | 'back' | 'forward'
type Hud = { kind: HudKind; label: string; value?: number }

type GestureState = {
  pointerId: number
  startX: number
  startY: number
  startTime: number
  width: number
  zone: 'volume' | 'brightness'
  mode: 'pending' | 'volume' | 'brightness'
  startValue: number
}

const SEEK_STEP = 10
const MIN_BRIGHTNESS = 0.3
const MAX_BRIGHTNESS = 1.75
const CONTROLS_HIDE_MS = 3600

const clock = (seconds: number) => {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

const isEnglishTrack = (track: Subtitle) =>
  /^en(?:[-_]|$)/i.test((track.lang || '').trim()) || /\benglish\b/i.test(track.label || '')

function preferredSubtitleIndex(subtitles: Subtitle[]): number | 'off' {
  if (subtitles.length === 0) return 'off'
  const english = subtitles.findIndex(isEnglishTrack)
  return english >= 0 ? english : 0
}

const MEDIA_ERROR_MESSAGES: Record<number, string> = {
  1: 'Playback was interrupted.',
  2: 'The connection dropped while loading this file.',
  3: 'This browser could not decode the video.',
  4: 'This file format or codec is not supported by this browser.',
}

const controlButton =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm text-foreground transition hover:border-primary/60 disabled:opacity-50'

const overlayButton =
  'pointer-events-auto inline-flex items-center justify-center rounded-full text-white transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'

function HudIcon({ kind }: { kind: HudKind }) {
  const className = 'size-5'
  if (kind === 'volume') return <Volume2Icon aria-hidden="true" className={className} />
  if (kind === 'brightness') return <SunIcon aria-hidden="true" className={className} />
  if (kind === 'back') return <RotateCcwIcon aria-hidden="true" className={className} />
  return <RotateCwIcon aria-hidden="true" className={className} />
}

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
  const [volume, setVolume] = useState(1)
  const [brightness, setBrightness] = useState(1)
  const [contrast, setContrast] = useState(1)
  const [subtitleIndex, setSubtitleIndex] = useState<number | 'off'>('off')
  const [fullscreen, setFullscreen] = useState(false)
  const [introOpen, setIntroOpen] = useState(false)
  const [introDone, setIntroDone] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [hud, setHud] = useState<Hud | null>(null)

  const shellRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const requestRef = useRef<AbortController | null>(null)
  const pausedRef = useRef(true)
  const volumeRef = useRef(1)
  const brightnessRef = useRef(1)
  const durationRef = useRef(0)
  const controlsVisibleRef = useRef(true)
  const controlsTimerRef = useRef<number | null>(null)
  const hudTimerRef = useRef<number | null>(null)
  const tapTimerRef = useRef<number | null>(null)
  const lastTapRef = useRef<{ time: number; x: number } | null>(null)
  const gestureRef = useRef<GestureState | null>(null)
  const subtitleIndexRef = useRef<number | 'off'>('off')

  const downloadHref = useMemo(() => {
    const params = new URLSearchParams({ movie: String(movieId) })
    if (mediaType === 'tv') {
      params.set('type', 'tv')
      params.set('season', String(season))
      params.set('episode', String(episode))
    }
    return `/downloads?${params.toString()}`
  }, [movieId, mediaType, season, episode])

  const subtitles = source?.subtitles ?? []

  const setControls = useCallback((visible: boolean) => {
    controlsVisibleRef.current = visible
    setControlsVisible(visible)
  }, [])

  const clearControlsTimer = useCallback(() => {
    if (controlsTimerRef.current !== null) {
      window.clearTimeout(controlsTimerRef.current)
      controlsTimerRef.current = null
    }
  }, [])

  const revealControls = useCallback(
    (autoHide = true) => {
      setControls(true)
      clearControlsTimer()
      if (autoHide && !pausedRef.current) {
        controlsTimerRef.current = window.setTimeout(() => {
          controlsTimerRef.current = null
          if (!pausedRef.current) setControls(false)
        }, CONTROLS_HIDE_MS)
      }
    },
    [clearControlsTimer, setControls],
  )

  const flashHud = useCallback((next: Hud, lingerMs = 800) => {
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    setHud(next)
    hudTimerRef.current = window.setTimeout(() => {
      hudTimerRef.current = null
      setHud(null)
    }, lingerMs)
  }, [])

  useEffect(() => {
    requestRef.current?.abort()
    setPhase('idle')
    setSource(null)
    setError(null)
    setPaused(true)
    pausedRef.current = true
    setWaiting(false)
    setTime(0)
    setDuration(0)
    durationRef.current = 0
    setSubtitleIndex('off')
    setIntroOpen(false)
    setIntroDone(false)
    setHud(null)
    clearControlsTimer()
    setControls(true)
  }, [movieId, mediaType, season, episode, clearControlsTimer, setControls])

  useEffect(() => {
    return () => {
      requestRef.current?.abort()
      if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current)
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current)
    }
  }, [])

  const applySubtitleMode = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const active = subtitleIndexRef.current
    const tracks = video.textTracks
    for (let index = 0; index < tracks.length; index += 1) {
      tracks[index].mode = active !== 'off' && index === active ? 'showing' : 'disabled'
    }
  }, [])

  useEffect(() => {
    subtitleIndexRef.current = subtitleIndex
    applySubtitleMode()
    const video = videoRef.current
    if (!video) return
    // The browser attaches TextTrack objects to <track> elements slightly after
    // mount, so re-apply once metadata is available instead of only on change.
    const frame = window.requestAnimationFrame(applySubtitleMode)
    const retry = window.setTimeout(applySubtitleMode, 250)
    const reapply = () => applySubtitleMode()
    video.addEventListener('loadedmetadata', reapply)
    video.addEventListener('canplay', reapply)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(retry)
      video.removeEventListener('loadedmetadata', reapply)
      video.removeEventListener('canplay', reapply)
    }
  }, [subtitleIndex, source, introOpen, applySubtitleMode])

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  useEffect(() => {
    if (!introOpen || !introDone) return
    if (source || phase === 'error') {
      setIntroOpen(false)
      setIntroDone(false)
    }
  }, [introOpen, introDone, source, phase])

  const startPlayback = useCallback(async () => {
    const controller = new AbortController()
    requestRef.current?.abort()
    requestRef.current = controller
    setPhase('loading')
    setError(null)
    setSource(null)
    setWaiting(false)
    setPaused(true)
    pausedRef.current = true
    setHud(null)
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
      const nextSubtitles = data.subtitles ?? []
      setSource({ url: data.url, subtitles: nextSubtitles, title: data.title })
      setSubtitleIndex(preferredSubtitleIndex(nextSubtitles))
      setTime(0)
      setDuration(0)
      durationRef.current = 0
      setPhase('ready')
    } catch (reason) {
      if (controller.signal.aborted) return
      setError(reason instanceof Error ? reason.message : 'This title could not be loaded.')
      setPhase('error')
    }
  }, [movieId, mediaType, season, episode])

  const beginPlayback = useCallback(() => {
    if (phase === 'loading') return
    setIntroDone(false)
    setIntroOpen(true)
    void startPlayback()
  }, [phase, startPlayback])

  const togglePlayback = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => {})
    else video.pause()
    revealControls()
  }, [revealControls])

  const seekTo = useCallback((value: number) => {
    const video = videoRef.current
    if (!video) return
    const limit = Number.isFinite(video.duration) ? video.duration : durationRef.current
    const next = Math.max(0, Math.min(limit || 0, value))
    video.currentTime = next
    setTime(next)
  }, [])

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current
      if (!video) return
      seekTo(video.currentTime + delta)
    },
    [seekTo],
  )

  const applyVolume = useCallback((next: number) => {
    const clamped = Math.min(1, Math.max(0, next))
    const video = videoRef.current
    volumeRef.current = clamped
    setVolume(clamped)
    setMuted(clamped === 0)
    if (video) {
      video.volume = clamped
      video.muted = clamped === 0
    }
  }, [])

  const changeVolume = useCallback(
    (delta: number) => {
      const next = Math.min(1, Math.max(0, volumeRef.current + delta))
      applyVolume(next)
      flashHud({ kind: 'volume', label: `Volume ${Math.round(next * 100)}%`, value: next })
    },
    [applyVolume, flashHud],
  )

  const applyBrightness = useCallback((next: number) => {
    const clamped = Math.min(MAX_BRIGHTNESS, Math.max(MIN_BRIGHTNESS, next))
    brightnessRef.current = clamped
    setBrightness(clamped)
    return clamped
  }, [])

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.muted || video.volume === 0) {
      const next = volumeRef.current > 0 ? volumeRef.current : 0.6
      applyVolume(next)
      flashHud({ kind: 'volume', label: `Volume ${Math.round(next * 100)}%`, value: next })
    } else {
      video.muted = true
      setMuted(true)
      flashHud({ kind: 'volume', label: 'Muted', value: 0 })
    }
  }, [applyVolume, flashHud])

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

  const applyRate = useCallback((next: number) => {
    setRate(next)
    if (videoRef.current) videoRef.current.playbackRate = next
  }, [])

  function closePlayer() {
    requestRef.current?.abort()
    videoRef.current?.pause()
    setSource(null)
    setPhase('idle')
    setError(null)
    setWaiting(false)
    setPaused(true)
    pausedRef.current = true
    setIntroOpen(false)
    setIntroDone(false)
    setTime(0)
    setDuration(0)
    durationRef.current = 0
    setSubtitleIndex('off')
    setHud(null)
    clearControlsTimer()
    setControls(true)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (target.closest('input, select, textarea, button, a')) return
    const actions: Record<string, () => void> = {
      ' ': togglePlayback,
      k: togglePlayback,
      f: toggleFullscreen,
      m: toggleMute,
      ArrowLeft: () => seekBy(-SEEK_STEP),
      ArrowRight: () => seekBy(SEEK_STEP),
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

  function onSurfacePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width) return
    const zone: GestureState['zone'] = event.clientX - rect.left < rect.width / 2 ? 'brightness' : 'volume'
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture is a convenience; ignore if the browser refuses it.
    }
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      width: rect.width,
      zone,
      mode: 'pending',
      startValue: zone === 'volume' ? volumeRef.current : brightnessRef.current,
    }
  }

  function onSurfacePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (gesture.mode === 'pending') {
      if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy)) return
      gesture.mode = gesture.zone
      revealControls()
    }
    const delta = Math.max(-1, Math.min(1, dx / (gesture.width * 0.65)))
    if (gesture.mode === 'volume') {
      const next = Math.min(1, Math.max(0, gesture.startValue + delta))
      applyVolume(next)
      flashHud({ kind: 'volume', label: `Volume ${Math.round(next * 100)}%`, value: next }, 1200)
    } else if (gesture.mode === 'brightness') {
      const next = applyBrightness(gesture.startValue + delta * (MAX_BRIGHTNESS - MIN_BRIGHTNESS))
      flashHud(
        {
          kind: 'brightness',
          label: `Brightness ${Math.round(next * 100)}%`,
          value: (next - MIN_BRIGHTNESS) / (MAX_BRIGHTNESS - MIN_BRIGHTNESS),
        },
        1200,
      )
    }
  }

  function onSurfacePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // Capture may already have been released.
    }

    if (gesture.mode !== 'pending') {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
      hudTimerRef.current = window.setTimeout(() => {
        hudTimerRef.current = null
        setHud(null)
      }, 700)
      revealControls()
      return
    }

    const elapsed = performance.now() - gesture.startTime
    if (elapsed > 350 || Math.abs(event.clientX - gesture.startX) > 14) return

    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const now = performance.now()
    const last = lastTapRef.current

    if (last && now - last.time < 320 && Math.abs(x - last.x) < 90) {
      lastTapRef.current = null
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current)
        tapTimerRef.current = null
      }
      if (x < rect.width * 0.35) {
        seekBy(-SEEK_STEP)
        flashHud({ kind: 'back', label: `-${SEEK_STEP} seconds` })
      } else if (x > rect.width * 0.65) {
        seekBy(SEEK_STEP)
        flashHud({ kind: 'forward', label: `+${SEEK_STEP} seconds` })
      } else {
        togglePlayback()
      }
      revealControls()
      return
    }

    lastTapRef.current = { time: now, x }
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current)
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null
      lastTapRef.current = null
      if (pausedRef.current) {
        revealControls(false)
      } else if (controlsVisibleRef.current) {
        clearControlsTimer()
        setControls(false)
      } else {
        revealControls()
      }
    }, 320)
  }

  function onSurfacePointerCancel(event: React.PointerEvent<HTMLDivElement>) {
    if (gestureRef.current?.pointerId !== event.pointerId) return
    gestureRef.current = null
  }

  function onShellPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse') return
    if (!controlsVisibleRef.current) revealControls()
  }

  const currentSubtitleValue = subtitleIndex === 'off' ? 'off' : String(subtitleIndex)
  const progressMax = duration > 0 ? duration : 0
  const progressValue = Math.min(time, progressMax)
  const interactive = controlsVisible ? 'pointer-events-auto' : 'pointer-events-none'

  return (
    <section id="watch" className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-8 sm:px-7 md:py-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-primary/20 pb-4">
        <div>
          <p className="text-[0.65rem] font-semibold tracking-[0.24em] text-primary uppercase">J4 MOVIES · CINEMA</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold sm:text-3xl">Now watching: {movieTitle}</h2>
        </div>
        {source && !introOpen && (
          <button
            type="button"
            onClick={closePlayer}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
          >
            Close player
          </button>
        )}
      </div>

      {introOpen ? (
        <CinemaWelcome title={movieTitle} loading={phase === 'loading'} onFinish={() => setIntroDone(true)} />
      ) : source ? (
        <div className="j4-player-in mt-0">
          <div
            ref={shellRef}
            role="group"
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerMove={onShellPointerMove}
            aria-label={`${movieTitle} player. Keyboard: space plays or pauses, arrow keys seek and change volume, F toggles fullscreen, M mutes. Touch: swipe left half for brightness, right half for volume, double tap a side to skip ${SEEK_STEP} seconds.`}
            className="group relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-[0_28px_90px_-30px_rgba(0,0,0,.95)] ring-1 ring-primary/25 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <video
              key={source.url}
              ref={videoRef}
              src={source.url}
              className="size-full touch-none object-contain select-none"
              autoPlay
              playsInline
              preload="metadata"
              style={{ filter: `brightness(${brightness}) contrast(${contrast})` }}
              onLoadedMetadata={(event) => {
                const video = event.currentTarget
                setDuration(Number.isFinite(video.duration) ? video.duration : 0)
                durationRef.current = Number.isFinite(video.duration) ? video.duration : 0
                video.playbackRate = rate
                video.volume = volumeRef.current
                void video.play().catch(() => {})
              }}
              onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
              onPlay={() => {
                pausedRef.current = false
                setPaused(false)
                revealControls()
              }}
              onPause={() => {
                pausedRef.current = true
                setPaused(true)
                revealControls(false)
              }}
              onEnded={() => {
                pausedRef.current = true
                setPaused(true)
                revealControls(false)
              }}
              onWaiting={() => setWaiting(true)}
              onPlaying={() => setWaiting(false)}
              onCanPlay={() => setWaiting(false)}
              onError={onVideoError}
            >
              {subtitles.map((track) => (
                <track key={track.src} kind="subtitles" label={track.label} srcLang={track.lang} src={track.src} />
              ))}
            </video>

            {/* Touch surface: swipe for volume/brightness, double tap to seek, single tap for controls. */}
            <div
              aria-hidden="true"
              className="absolute inset-0 z-10 touch-none select-none"
              onPointerDown={onSurfacePointerDown}
              onPointerMove={onSurfacePointerMove}
              onPointerUp={onSurfacePointerUp}
              onPointerCancel={onSurfacePointerCancel}
              onDoubleClick={(event) => event.preventDefault()}
            />

            {waiting && !error && (
              <div className="pointer-events-none absolute inset-0 z-[15] flex items-center justify-center">
                <LoaderCircleIcon aria-hidden="true" className="size-11 animate-spin text-white" />
                <span className="sr-only">Buffering</span>
              </div>
            )}

            {hud && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-[16%] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2 rounded-2xl bg-black/70 px-4 py-2.5 text-white backdrop-blur-sm"
              >
                <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                  <HudIcon kind={hud.kind} />
                  {hud.label}
                </span>
                {hud.value !== undefined && (
                  <span className="block h-1 w-28 overflow-hidden rounded-full bg-white/25">
                    <span
                      className="block h-full rounded-full bg-primary transition-[width] duration-100"
                      style={{ width: `${Math.round(Math.max(0, Math.min(1, hud.value)) * 100)}%` }}
                    />
                  </span>
                )}
              </div>
            )}

            {/* Overlay controls */}
            <div
              className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-between transition-opacity duration-300 ${
                controlsVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className="bg-linear-to-b from-black/80 via-black/30 to-transparent px-3 pt-3 pb-8 sm:px-4 sm:pt-4">
                <p className="truncate text-xs font-semibold tracking-[0.18em] text-white/85 uppercase sm:text-sm">
                  {source.title || movieTitle}
                </p>
              </div>

              {!waiting && !error && (
                <div className={`absolute inset-0 flex items-center justify-center gap-5 sm:gap-10 ${interactive}`}>
                  <button
                    type="button"
                    onClick={() => {
                      seekBy(-SEEK_STEP)
                      flashHud({ kind: 'back', label: `-${SEEK_STEP} seconds` })
                      revealControls()
                    }}
                    aria-label={`Back ${SEEK_STEP} seconds`}
                    className={`${overlayButton} hidden size-12 bg-black/35 sm:inline-flex`}
                  >
                    <RotateCcwIcon aria-hidden="true" className="size-6" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayback}
                    aria-label={paused ? 'Play' : 'Pause'}
                    className="pointer-events-auto inline-flex size-14 items-center justify-center rounded-full bg-primary/95 text-primary-foreground shadow-[0_0_45px_-10px_rgba(229,9,20,.8)] transition hover:scale-105 hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:size-20"
                  >
                    {paused ? (
                      <PlayIcon aria-hidden="true" className="ml-0.5 size-6 fill-current sm:ml-1 sm:size-9" />
                    ) : (
                      <PauseIcon aria-hidden="true" className="size-6 sm:size-9" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      seekBy(SEEK_STEP)
                      flashHud({ kind: 'forward', label: `+${SEEK_STEP} seconds` })
                      revealControls()
                    }}
                    aria-label={`Forward ${SEEK_STEP} seconds`}
                    className={`${overlayButton} hidden size-12 bg-black/35 sm:inline-flex`}
                  >
                    <RotateCwIcon aria-hidden="true" className="size-6" />
                  </button>
                </div>
              )}

              <div
                className={`bg-linear-to-t from-black/90 via-black/55 to-transparent px-3 pt-10 pb-3 sm:px-4 sm:pb-4 ${interactive}`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-white/85 tabular-nums">{clock(time)}</span>
                  <input
                    type="range"
                    aria-label="Seek"
                    aria-valuetext={`${clock(time)} of ${clock(duration)}`}
                    min={0}
                    max={progressMax}
                    step={0.1}
                    value={progressValue}
                    disabled={progressMax <= 0}
                    onChange={(event) => seekTo(Number(event.target.value))}
                    onPointerUp={() => revealControls()}
                    className="j4-range min-w-0 flex-1"
                  />
                  <span className="font-mono text-[11px] text-white/85 tabular-nums">{clock(duration)}</span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={togglePlayback}
                      aria-label={paused ? 'Play' : 'Pause'}
                      className={`${overlayButton} size-10`}
                    >
                      {paused ? (
                        <PlayIcon aria-hidden="true" className="size-5 fill-current" />
                      ) : (
                        <PauseIcon aria-hidden="true" className="size-5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-pressed={muted}
                      aria-label={muted ? 'Unmute' : 'Mute'}
                      className={`${overlayButton} size-10`}
                    >
                      {muted ? (
                        <VolumeXIcon aria-hidden="true" className="size-5" />
                      ) : (
                        <Volume2Icon aria-hidden="true" className="size-5" />
                      )}
                    </button>
                    <input
                      type="range"
                      aria-label="Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(event) => applyVolume(Number(event.target.value))}
                      onPointerUp={() => revealControls()}
                      className="j4-range hidden w-24 sm:block"
                    />
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5">
                    {subtitles.length > 0 && (
                      <label className={`flex items-center ${interactive}`}>
                        <span className="sr-only">Subtitles</span>
                        <select
                          aria-label="Subtitles"
                          value={currentSubtitleValue}
                          onChange={(event) => {
                            setSubtitleIndex(event.target.value === 'off' ? 'off' : Number(event.target.value))
                            revealControls()
                          }}
                          className="h-9 max-w-28 rounded-lg border border-white/20 bg-black/70 px-2 text-xs text-white sm:max-w-none"
                        >
                          <option value="off">Subtitles off</option>
                          {subtitles.map((track, index) => (
                            <option key={track.src} value={index}>
                              {track.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={togglePictureInPicture}
                      aria-label="Picture in picture"
                      className={`${overlayButton} size-10`}
                    >
                      <PictureInPicture2Icon aria-hidden="true" className="size-5" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-pressed={fullscreen}
                      aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      className={`${overlayButton} size-10`}
                    >
                      {fullscreen ? (
                        <Minimize2Icon aria-hidden="true" className="size-5" />
                      ) : (
                        <Maximize2Icon aria-hidden="true" className="size-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/90 px-6 text-center"
              >
                <p className="max-w-md text-sm text-white/90">{error}</p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void startPlayback()}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-bold tracking-wider text-primary-foreground uppercase"
                  >
                    <RefreshCwIcon aria-hidden="true" className="size-4" /> Retry playback
                  </button>
                  <a href={downloadHref} className="text-xs text-white/70 underline underline-offset-4">
                    Save an authorised file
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
              {subtitles.length > 0 && (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Subtitles
                  <select
                    aria-label="Subtitles"
                    value={currentSubtitleValue}
                    onChange={(event) => setSubtitleIndex(event.target.value === 'off' ? 'off' : Number(event.target.value))}
                    className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                  >
                    <option value="off">Off</option>
                    {subtitles.map((track, index) => (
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
                  min={MIN_BRIGHTNESS}
                  max={MAX_BRIGHTNESS}
                  step={0.05}
                  value={brightness}
                  onChange={(event) => applyBrightness(Number(event.target.value))}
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
          <button
            type="button"
            onClick={beginPlayback}
            disabled={phase === 'loading'}
            aria-label={`Play ${movieTitle}`}
            className="j4-play-pulse relative flex size-20 items-center justify-center rounded-full border border-primary/45 bg-primary/10 text-primary shadow-[0_0_45px_-12px_rgba(220,175,95,.35)] transition hover:scale-105 hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:opacity-70 sm:size-24"
          >
            {phase === 'loading' ? (
              <LoaderCircleIcon aria-hidden="true" className="size-9 animate-spin" />
            ) : (
              <PlayIcon aria-hidden="true" className="ml-1 size-9 fill-current sm:size-10" />
            )}
          </button>
          <div className="relative">
            <p className="font-serif text-2xl font-semibold sm:text-3xl">
              {phase === 'loading' ? 'Preparing your screening' : 'Play from the J4 MOVIES library'}
            </p>
            <p className="mt-2 max-w-md text-sm text-white/55">
              Titles with a registered, rights-cleared file play here with English subtitles when available.
            </p>
          </div>
          {error && (
            <p role="alert" className="relative max-w-lg text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={beginPlayback}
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
            {phase === 'loading' ? 'Connecting' : phase === 'error' ? 'Try again' : 'Watch movie'}
          </button>
        </div>
      )}

      <DownloadPanel movie={movieId} mediaType={mediaType} season={season} episode={episode} compact />
    </section>
  )
}
