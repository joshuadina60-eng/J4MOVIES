'use client'

import { useState } from 'react'
import { PlayIcon, XIcon, LoaderCircleIcon, RefreshCwIcon } from 'lucide-react'

type MoviePlayerProps = {
  movieId: number
  movieTitle: string
}

export function MoviePlayer({ movieId, movieTitle }: MoviePlayerProps) {
  const [playerUrl, setPlayerUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [frameLoaded, setFrameLoaded] = useState(false)

  async function startPlayback() {
    setLoading(true)
    setError(null)
    setPlayerUrl(null)
    setFrameLoaded(false)
    try {
      const response = await fetch(`/api/player/${movieId}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !data.url) throw new Error(data.error || 'Unable to load this movie.')
      setPlayerUrl(data.url)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load this movie.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section id="watch" className="mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-10 sm:px-8 md:py-14">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-primary/25 pb-4">
        <div>
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-primary">The screening room</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold sm:text-3xl">Now showing: {movieTitle}</h2>
        </div>
        {playerUrl && (
          <button
            type="button"
            onClick={() => setPlayerUrl(null)}
            className="inline-flex items-center gap-2 rounded-sm border border-border px-4 py-2 text-sm text-muted-foreground transition hover:border-primary/50 hover:bg-muted hover:text-foreground"
          >
            <XIcon className="size-4" /> Close player
          </button>
        )}
      </div>

      {playerUrl ? (
        <div className="relative aspect-video w-full overflow-hidden rounded-md bg-black ring-1 ring-primary/35 shadow-[0_24px_70px_-30px_rgba(0,0,0,0.9)]">
          {!frameLoaded && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black text-center text-white">
              <LoaderCircleIcon className="size-8 animate-spin text-primary" />
              <p className="text-sm">Connecting to the player…</p>
              <p className="max-w-sm px-4 text-xs text-white/60">
                The video provider may take a moment to respond.
              </p>
            </div>
          )}
          <iframe
            key={playerUrl}
            src={playerUrl}
            title={`Watch ${movieTitle}`}
            className="absolute inset-0 size-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setFrameLoaded(true)}
          />
        </div>
      ) : (
        <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-md border border-primary/20 bg-[radial-gradient(ellipse_at_center,rgba(100,50,40,0.18),transparent_65%),var(--card)] px-5 py-10 text-center">
          <div className="flex size-14 items-center justify-center rounded-full border border-primary/40 bg-background text-primary shadow-[0_0_30px_-10px_var(--primary)]">
            {loading ? <LoaderCircleIcon className="size-7 animate-spin" /> : <PlayIcon className="size-7 fill-current" />}
          </div>
          <div>
            <p className="font-serif text-xl font-semibold">{loading ? 'Preparing the screening…' : 'Your screening is ready'}</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {loading ? 'Connecting to the available player.' : 'Start the player for this film.'}
            </p>
          </div>
          {error && <p role="alert" className="max-w-lg text-sm text-destructive">{error}</p>}
          <button
            type="button"
            onClick={startPlayback}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-sm border border-primary/60 bg-primary px-7 py-3 text-xs font-bold tracking-[0.15em] text-primary-foreground uppercase shadow-lg shadow-black/20 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? <LoaderCircleIcon className="size-4 animate-spin" /> : error ? <RefreshCwIcon className="size-4" /> : <PlayIcon className="size-4 fill-current" />}
            {loading ? 'Loading player' : error ? 'Try again' : 'Play movie'}
          </button>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Playback requires a stream supported by the external player.
      </p>
    </section>
  )
}
