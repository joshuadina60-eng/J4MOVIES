import type { Metadata } from 'next'
import { DownloadPanel } from '@/components/download-panel'
import Link from 'next/link'
import { DownloadIcon, PlayCircleIcon } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Downloads',
  description: 'Your J4 MOVIES downloads.',
}

export default async function DownloadsPage({ searchParams }: { searchParams: Promise<{ movie?: string }> }) {
  const requested = Number((await searchParams).movie)
  const movie = Number.isSafeInteger(requested) && requested > 0 ? requested : null
  return (
    <main className="mx-auto min-h-[65vh] w-full max-w-4xl px-5 py-8 sm:px-8">
      <div className="panel p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-3 font-serif text-2xl sm:text-3xl"><DownloadIcon aria-hidden="true" className="size-7" />Downloads</h1>
          <Link href="/" className="pill"><PlayCircleIcon aria-hidden="true" className="size-4" />Browse movies</Link>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Downloads are available for selected titles.</p>
        {movie ? (
          <DownloadPanel movie={movie} />
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Open a movie page and choose Download to prepare a file.
          </p>
        )}
      </div>
    </main>
  )
}
