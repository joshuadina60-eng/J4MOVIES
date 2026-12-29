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

  async function startPlayback() {
    setLoading(true)
    setError(null)
    setPlayerUrl(null)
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
    <section id="watch" className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Now showing</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold">Watch {movieTitle}</h2>
        </div>
        {playerUrl && (
          <button
            type="button"
            onClick={() => setPlayerUrl(null)}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <XIcon className="size-4" /> Close player
          </button>
        )}
      </div>

      {playerUrl ? (
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-border">
          <iframe
            src={playerUrl}
            title={`Watch ${movieTitle}`}
            className="absolute inset-0 size-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="origin"
          />
        </div>
      ) : (
        <div className="flex min-h-52 flex-col items-center justify-center gap-4 rounded-xl border border-border bg-card px-5 py-10 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary">
            {loading ? <LoaderCircleIcon className="size-7 animate-spin" /> : <PlayIcon className="size-7 fill-current" />}
          </div>
          <div>
            <p className="font-medium">{loading ? 'Finding available streams…' : 'Ready to watch?'}</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {loading ? 'Connecting to the streaming provider.' : 'Load the available streaming sources for this movie.'}
            </p>
          </div>
          {error && <p role="alert" className="max-w-lg text-sm text-destructive">{error}</p>}
          <button
            type="button"
            onClick={startPlayback}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? <LoaderCircleIcon className="size-4 animate-spin" /> : error ? <RefreshCwIcon className="size-4" /> : <PlayIcon className="size-4 fill-current" />}
            {loading ? 'Loading player' : error ? 'Try again' : 'Play movie'}
          </button>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Playback availability depends on the external streaming provider and its supported sources.
      </p>
    </section>
  )
}
