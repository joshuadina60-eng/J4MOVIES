import type { Metadata } from 'next'
import { DownloadPanel } from '@/components/download-panel'
import Link from 'next/link'
import { DownloadIcon, PlayCircleIcon } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Downloads',
  description: 'Your J4 MOVIES downloads.',
}

type DownloadsSearchParams = {
  movie?: string
  type?: string
  season?: string
  episode?: string
}

function positiveInteger(raw: string | undefined): number | undefined {
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : undefined
}

export default async function DownloadsPage({ searchParams }: { searchParams: Promise<DownloadsSearchParams> }) {
  const query = await searchParams
  const movie = positiveInteger(query.movie)
  const mediaType = query.type === 'tv' ? 'tv' : 'movie'
  const season = positiveInteger(query.season)
  const episode = positiveInteger(query.episode)
  return (
    <main className="mx-auto min-h-[65vh] w-full max-w-4xl px-5 py-8 sm:px-8">
      <div className="panel p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-3 font-serif text-2xl sm:text-3xl"><DownloadIcon aria-hidden="true" className="size-7" />Downloads</h1>
          <Link href="/" className="pill"><PlayCircleIcon aria-hidden="true" className="size-4" />Browse movies</Link>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {movie
            ? 'Your download starts automatically: J4 MOVIES scans the movie, prepares the watermarked file and sends it to your browser.'
            : 'Open a film or episode page and choose Download to start a one-tap download.'}
        </p>
        <DownloadPanel movie={movie} mediaType={mediaType} season={season} episode={episode} autoStart />
      </div>
    </main>
  )
}
