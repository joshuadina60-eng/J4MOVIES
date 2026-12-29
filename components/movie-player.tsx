'use client'

import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react'
import {
  PlayIcon, XIcon, LoaderCircleIcon, RefreshCwIcon, MaximizeIcon,
  Volume2Icon, SunIcon, DownloadIcon, PauseIcon,
} from 'lucide-react'

type MoviePlayerProps = { movieId: number; movieTitle: string }
type TouchStart = { x: number; y: number; volume: number; brightness: number; side: 'left' | 'right' }

const isDirectVideo = (url: string) => /\.(mp4|m4v|webm|mov)(?:$|[?#])/i.test(url)

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function MoviePlayer({ movieId, movieTitle }: MoviePlayerProps) {
  const [playerUrl, setPlayerUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [frameLoaded, setFrameLoaded] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [brightness, setBrightness] = useState(1)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [subs, setSubs] = useState<{ label: string; lang: string; src: string }[]>([])
  const [intro, setIntro] = useState(false)
  const [gestureLabel, setGestureLabel] = useState('')
  const shellRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const touchRef = useRef<TouchStart | null>(null)
  const direct = !!playerUrl && isDirectVideo(playerUrl)

  useEffect(() => {
    if (!intro) return
    const timer = window.setTimeout(() => setIntro(false), 3500)
    return () => window.clearTimeout(timer)
  }, [intro])

  async function startPlayback() {
    setIntro(true)
    setLoading(true); setError(null); setPlayerUrl(null); setFrameLoaded(false)
    try {
      const response = await fetch(`/api/player/${movieId}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !data.url) throw new Error(data.error || 'Unable to load this movie.')
      setSubs(data.subtitles || []); setPlayerUrl(data.url)
    } catch (reason) {
      setIntro(false); setError(reason instanceof Error ? reason.message : 'Unable to load this movie.')
    } finally { setLoading(false) }
  }

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().then(() => setPlaying(true)).catch(() => setError('Playback could not start. Try again.'))
    else { video.pause(); setPlaying(false) }
  }, [])

  const seek = (to: number) => { const v = videoRef.current; if (v) v.currentTime = Math.max(0, Math.min(v.duration || 0, to)) }
  const setLevel = (n: number) => { const next = Math.max(0, Math.min(1, n)); setVolume(next); if (videoRef.current) videoRef.current.volume = next }
  function onKey(e: React.KeyboardEvent) {
    const v = videoRef.current
    if (!v || (e.target as HTMLElement).matches('input,select,button')) return
    const actions: Record<string, () => void> = { ' ': togglePlay, k: togglePlay, f: fullscreen, m: () => { v.muted = !v.muted }, ArrowLeft: () => seek(v.currentTime - 10), ArrowRight: () => seek(v.currentTime + 10), ArrowUp: () => setLevel(volume + 0.1), ArrowDown: () => setLevel(volume - 0.1) }
    if (actions[e.key]) { e.preventDefault(); actions[e.key]() }
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (!direct || event.touches.length !== 1 || (event.target as HTMLElement).closest('[data-controls]')) return
    const touch = event.touches[0]
    const rect = event.currentTarget.getBoundingClientRect()
    touchRef.current = { x: touch.clientX, y: touch.clientY, volume, brightness, side: touch.clientX < rect.left + rect.width / 2 ? 'left' : 'right' }
  }
  function onTouchMove(event: TouchEvent<HTMLDivElement>) {
    const start = touchRef.current
    if (!start || !direct || event.touches.length !== 1) return
    const delta = start.y - event.touches[0].clientY
    const amount = Math.max(-1, Math.min(1, delta / 220))
    if (start.side === 'left') {
      const next = Math.max(0.35, Math.min(1.35, start.brightness + amount))
      setBrightness(next); setGestureLabel(`Brightness ${Math.round(next / 1.35 * 100)}%`)
    } else {
      const next = Math.max(0, Math.min(1, start.volume + amount))
      setVolume(next)
      if (videoRef.current) videoRef.current.volume = next
      setGestureLabel(`Volume ${Math.round(next * 100)}%`)
    }
  }
  function onTouchEnd() { touchRef.current = null; window.setTimeout(() => setGestureLabel(''), 850) }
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
        {playerUrl && <button type="button" onClick={() => { setPlayerUrl(null); setPlaying(false); setIntro(false) }} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground"><XIcon className="size-4"/> Close player</button>}
      </div>

      {playerUrl || intro ? (
        <div ref={shellRef} tabIndex={0} onKeyDown={onKey} className="group relative aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-primary/25 shadow-[0_28px_90px_-30px_rgba(0,0,0,.95)]" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          {intro ? (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_center,#1c140b,#000_70%)] px-4 text-center font-serif">
              <p className="text-base tracking-[0.4em] text-white/75 sm:text-2xl">WELCOME TO</p>
              <p className="text-4xl font-bold tracking-[0.12em] text-primary sm:text-7xl">J4MOVIES</p>
              <span className="h-px w-32 bg-primary/60" />
            </div>
          ) : !playerUrl ? null : direct ? (
            <video autoPlay ref={videoRef} src={playerUrl} className="size-full object-contain" playsInline controls={false} onLoadedData={() => setFrameLoaded(true)} onLoadedMetadata={e => setDuration(e.currentTarget.duration)} onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} style={{ filter: `brightness(${brightness})` }} onClick={togglePlay}>{subs.map(t => <track key={t.src} kind="subtitles" label={t.label} srcLang={t.lang} src={t.src} />)}</video>
          ) : (
            <iframe key={playerUrl} src={playerUrl} title={`Watch ${movieTitle}`} className="absolute inset-0 size-full border-0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-downloads" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setFrameLoaded(true)} />
          )}
          {!intro && !frameLoaded && <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black text-center text-white"><LoaderCircleIcon className="size-9 animate-spin text-primary"/><p className="text-sm">Preparing your movie…</p></div>}
          {direct && <>
            <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay} className="absolute inset-0 m-auto flex size-16 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100 focus:opacity-100">{playing ? <PauseIcon className="size-7"/> : <PlayIcon className="ml-1 size-7 fill-current"/>}</button>
            {gestureLabel && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-black/75 px-5 py-3 text-sm font-semibold text-white backdrop-blur">{gestureLabel}</span></div>}
          </>}
          <button type="button" onClick={fullscreen} aria-label="Fullscreen" className="absolute right-3 top-3 z-20 rounded-full bg-black/60 p-2 text-white/80 opacity-0 transition hover:bg-black/90 group-hover:opacity-100 focus:opacity-100"><MaximizeIcon className="size-4"/></button>
        </div>
      ) : (
        <div className="relative flex min-h-[300px] flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border border-primary/20 bg-[radial-gradient(ellipse_at_center,rgba(120,75,35,.2),transparent_65%),#080807] px-5 py-12 text-center sm:min-h-[430px]">
          <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.025),transparent)]"/>
          <div className="relative flex size-20 items-center justify-center rounded-full border border-primary/45 bg-primary/10 text-primary shadow-[0_0_45px_-12px_rgba(220,175,95,.35)]">{loading ? <LoaderCircleIcon className="size-9 animate-spin"/> : <PlayIcon className="size-9 fill-current"/>}</div>
          <div className="relative"><p className="font-serif text-2xl font-semibold sm:text-3xl">{loading ? 'Preparing your screening' : 'Your cinema is ready'}</p><p className="mt-2 max-w-md text-sm text-white/55">Settle in and enjoy the film.</p></div>
          {error && <p role="alert" className="relative max-w-lg text-sm text-destructive">{error}</p>}
          <button type="button" onClick={startPlayback} disabled={loading} className="relative inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3 text-xs font-bold tracking-[.16em] text-primary-foreground uppercase shadow-lg transition hover:brightness-110 disabled:opacity-60">{loading ? <LoaderCircleIcon className="size-4 animate-spin"/> : error ? <RefreshCwIcon className="size-4"/> : <PlayIcon className="size-4 fill-current"/>}{loading ? 'Connecting' : error ? 'Try again' : 'Watch movie'}</button>
        </div>
      )}
      {playerUrl && direct && <div data-controls className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <input aria-label="Timeline" type="range" min={0} max={duration || 0} step={0.1} value={time} onChange={e => seek(Number(e.target.value))} className="w-full accent-primary" />
        <button className="rounded border border-border px-3 py-2" onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
        <button className="rounded border border-border px-3 py-2" onClick={() => seek(time - 10)}>-10s</button>
        <button className="rounded border border-border px-3 py-2" onClick={() => seek(time + 10)}>+10s</button>
        <span>{clock(time)} / {clock(duration)}</span>
        <label className="flex items-center gap-1">Volume <input type="range" min={0} max={1} step={0.05} value={volume} onChange={e => setLevel(Number(e.target.value))} className="w-24 accent-primary" /></label>
        <select aria-label="Playback speed" defaultValue="1" onChange={e => { if (videoRef.current) videoRef.current.playbackRate = Number(e.target.value) }} className="rounded border border-border bg-card p-2">{[0.5, 1, 1.25, 1.5, 2].map(r => <option key={r} value={r}>{r}×</option>)}</select>
        {subs.length > 0 && <select aria-label="Subtitles" defaultValue="" onChange={e => Array.from(videoRef.current?.textTracks ?? []).forEach(t => { t.mode = t.language === e.target.value ? 'showing' : 'disabled' })} className="rounded border border-border bg-card p-2"><option value="">Subtitles off</option>{subs.map(t => <option key={t.lang} value={t.lang}>{t.label}</option>)}</select>}
        <button className="rounded border border-border px-3 py-2" onClick={() => void videoRef.current?.requestPictureInPicture?.().catch(() => setError('Picture-in-picture is not available here.'))}>Picture-in-picture</button>
        <button className="rounded border border-border px-3 py-2" onClick={fullscreen}>Fullscreen</button>
        <a className="rounded border border-primary/50 px-3 py-2" href={`/downloads?movie=${movieId}`}>Download</a>
      </div>}
    </section>
  )
}
