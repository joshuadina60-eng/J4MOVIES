'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DownloadPanel } from '@/components/download-panel'
import {
  PlayIcon, XIcon, LoaderCircleIcon, RefreshCwIcon, SunIcon, PauseIcon,
} from 'lucide-react'

type MoviePlayerProps = {
  movieId: number
  movieTitle: string
  mediaType?: 'movie' | 'tv'
  season?: number
  episode?: number
}
const isDirectVideo = (url: string) => /\.(mp4|m4v|webm|mov)(?:$|[?#])/i.test(url)

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function MoviePlayer({
  movieId,
  movieTitle,
  mediaType = 'movie',
  season = 1,
  episode = 1,
}: MoviePlayerProps) {
  const [playerUrl, setPlayerUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [frameLoaded, setFrameLoaded] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [brightness, setBrightness] = useState(1)
  const [contrast, setContrast] = useState(1)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [subs, setSubs] = useState<{ label: string; lang: string; src: string }[]>([])
  const shellRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [buffering, setBuffering] = useState(false)
  const direct = !!playerUrl && isDirectVideo(playerUrl)

  useEffect(() => {
    if (!playerUrl || direct) return
    function onBingeMessage(event: MessageEvent) {
      if (event.origin !== 'https://bingeapi.st') return
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return
      const data = event.data
      if (!data || data.source !== 'bingeapi_player' || typeof data.event !== 'string') return

      switch (data.event) {
        case 'play': setBuffering(false); break
        case 'buffering':
          if (typeof data.info === 'boolean') setBuffering(data.info)
          break
        case 'serverchange':
          setBuffering(true)
          break
        case 'error':
          setBuffering(false)
          setError('This title could not start. Please try again.')
          break
      }
    }
    window.addEventListener('message', onBingeMessage)
    return () => window.removeEventListener('message', onBingeMessage)
  }, [playerUrl, direct])

  async function startPlayback() {
    setLoading(true); setError(null); setPlayerUrl(null); setFrameLoaded(false); setBuffering(false); setTime(0); setDuration(0)
    try {
      const params = new URLSearchParams()
      if (mediaType === 'tv') {
        params.set('type', 'tv')
        params.set('season', String(season))
        params.set('episode', String(episode))
      }
      const response = await fetch(`/api/player/${movieId}${params.size ? `?${params}` : ''}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !data.url) throw new Error(data.error || 'Unable to load this movie.')
      setSubs(data.subtitles || []); setPlayerUrl(data.url)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load this movie.')
    } finally { setLoading(false) }
  }

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (video) {
      if (video.paused) void video.play().then(() => setPlaying(true)).catch(() => setError('Playback could not start. Try again.'))
      else { video.pause(); setPlaying(false) }
    }
  }, [])

  const seek = (to: number) => { const v = videoRef.current; const next = Math.max(0, Math.min(duration || v?.duration || 0, to)); if (v) v.currentTime = next }
  const setLevel = (n: number) => { const next = Math.max(0, Math.min(1, n)); setVolume(next); if (videoRef.current) videoRef.current.volume = next }
  function onKey(e: React.KeyboardEvent) {
    if ((e.target as HTMLElement).matches('input,select,button')) return
    const v = videoRef.current
    if (!v) return
    const currentTime = v?.currentTime ?? time
    const actions: Record<string, () => void> = {
      ' ': togglePlay, k: togglePlay, f: fullscreen,
      m: () => {
        v.muted = !v.muted
      },
      ArrowLeft: () => seek(currentTime - 10),
      ArrowRight: () => seek(currentTime + 10),
      ArrowUp: () => setLevel(volume + 0.1),
      ArrowDown: () => setLevel(volume - 0.1),
    }
    if (actions[e.key]) { e.preventDefault(); actions[e.key]() }
  }

  function fullscreen() {
    const shell = shellRef.current
    if (!shell) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void shell.requestFullscreen?.()
  }

  return (
    <section id="watch" className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-8 sm:px-7 md:py-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-primary/20 pb-4">
        <div>
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-primary">J4 MOVIES · CINEMA</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold sm:text-3xl">Now watching: {movieTitle}</h2>
        </div>
        {playerUrl && <button type="button" onClick={() => { setPlayerUrl(null); setPlaying(false); setBuffering(false); setError(null) }} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground"><XIcon className="size-4"/> Close player</button>}
      </div>

      {playerUrl ? (
        <div ref={shellRef} tabIndex={0} onKeyDown={onKey} className="group relative aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-primary/25 shadow-[0_28px_90px_-30px_rgba(0,0,0,.95)] [&:fullscreen]:aspect-auto [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:rounded-none">
          {direct ? (
            <video autoPlay ref={videoRef} src={playerUrl} className="size-full object-contain" playsInline controls={false} onLoadedData={() => setFrameLoaded(true)} onLoadedMetadata={e => setDuration(e.currentTarget.duration)} onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} style={{ filter: `brightness(${brightness}) contrast(${contrast})` }} onClick={togglePlay}>{subs.map(t => <track key={t.src} kind="subtitles" label={t.label} srcLang={t.lang} src={t.src} />)}</video>
          ) : (
            <iframe
              key={playerUrl}
              ref={frameRef}
              src={playerUrl}
              title={`Watch ${movieTitle}`}
              className="absolute inset-0 size-full border-0"
              style={{ filter: `brightness(${brightness}) contrast(${contrast})` }}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setFrameLoaded(true)}
            />
          )}
          {(!frameLoaded || buffering) && !error && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/55 text-white"><LoaderCircleIcon className="size-10 animate-spin text-white"/></div>}
          {error && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/85 px-6 text-center">
              <p className="max-w-md text-sm text-white/90">{error}</p>
              <button type="button" onClick={startPlayback} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground">
                <RefreshCwIcon className="size-4"/> Retry playback
              </button>
            </div>
          )}
          {direct && <>
            <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay} className="absolute inset-0 m-auto flex size-16 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100 focus:opacity-100">{playing ? <PauseIcon className="size-7"/> : <PlayIcon className="ml-1 size-7 fill-current"/>}</button>
          </>}
        </div>
      ) : (
        <div className="relative flex min-h-[300px] flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border border-primary/20 bg-[radial-gradient(ellipse_at_center,rgba(120,75,35,.2),transparent_65%),#080807] px-5 py-12 text-center sm:min-h-[430px]">
          <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.025),transparent)]"/>
          <button type="button" onClick={startPlayback} disabled={loading} aria-label={error ? 'Try starting the movie again' : `Watch ${movieTitle}`} className="relative flex size-20 items-center justify-center rounded-full border border-primary/45 bg-primary/10 text-primary shadow-[0_0_45px_-12px_rgba(220,175,95,.35)] transition hover:scale-105 hover:bg-primary/20 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70">{loading ? <LoaderCircleIcon className="size-9 animate-spin"/> : <PlayIcon className="size-9 fill-current"/>}</button>
          <div className="relative"><p className="font-serif text-2xl font-semibold sm:text-3xl">{loading ? 'Preparing your screening' : 'Your cinema is ready'}</p><p className="mt-2 max-w-md text-sm text-white/55">Settle in and enjoy the film.</p></div>
          {error && <p role="alert" className="relative max-w-lg text-sm text-destructive">{error}</p>}
          <button type="button" onClick={startPlayback} disabled={loading} className="relative inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3 text-xs font-bold tracking-[.16em] text-primary-foreground uppercase shadow-lg transition hover:brightness-110 disabled:opacity-60">{loading ? <LoaderCircleIcon className="size-4 animate-spin"/> : error ? <RefreshCwIcon className="size-4"/> : <PlayIcon className="size-4 fill-current"/>}{loading ? 'Connecting' : error ? 'Try again' : 'Watch movie'}</button>
        </div>
      )}
      {playerUrl && direct && <div data-controls className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#101010] p-3 text-sm shadow-lg">
        <input aria-label="Timeline" type="range" min={0} max={duration || 0} step={0.1} value={time} onChange={e => seek(Number(e.target.value))} className="w-full accent-primary" />
        <button className="rounded border border-border px-3 py-2" onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded border border-border px-3 py-2" onClick={() => seek(time - 10)}>-10s</button>
        <button className="rounded border border-border px-3 py-2" onClick={() => seek(time + 10)}>+10s</button>
        <span>{clock(time)} / {clock(duration)}</span>
        <label className="flex items-center gap-1">Volume <input type="range" min={0} max={1} step={0.05} value={volume} onChange={e => setLevel(Number(e.target.value))} className="w-24 accent-primary" /></label>
        <label className="flex items-center gap-1"><SunIcon className="size-4"/> Brightness <input aria-label="Picture brightness" type="range" min={0.5} max={1.5} step={0.05} value={brightness} onChange={e => setBrightness(Number(e.target.value))} className="w-20 accent-primary" /></label>
        <label className="flex items-center gap-1">Contrast <input aria-label="Picture contrast" type="range" min={0.5} max={1.5} step={0.05} value={contrast} onChange={e => setContrast(Number(e.target.value))} className="w-20 accent-primary" /></label>
        {subs.length > 0 && <select aria-label="Subtitles" defaultValue="" onChange={e => Array.from(videoRef.current?.textTracks ?? []).forEach(t => { t.mode = t.language === e.target.value ? 'showing' : 'disabled' })} className="rounded border border-border bg-card p-2"><option value="">Subtitles off</option>{subs.map(t => <option key={t.lang} value={t.lang}>{t.label}</option>)}</select>}
        <button className="rounded border border-border px-3 py-2" onClick={fullscreen}>Fullscreen</button>
        <a className="rounded border border-primary/50 px-3 py-2" href={`/downloads?movie=${movieId}`}>Download</a>
      </div>}
      <DownloadPanel movie={movieId} mediaType={mediaType} season={season} episode={episode} compact />
    </section>
  )
}
