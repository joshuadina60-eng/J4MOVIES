import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeftIcon, DownloadIcon } from 'lucide-react'
import { MoviePlayer } from '@/components/movie-player'
import type { MovieDetail } from '@/lib/types'

/** Detail page for an administrator-added title that has no TMDB entry. */
export function LibraryMovieView({ movie }: { movie: MovieDetail }) {
  return (
    <div>
      <section className="relative isolate mx-4 mt-4 max-w-7xl overflow-hidden rounded-3xl border border-border sm:mx-8 xl:mx-auto">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-primary/15 via-background to-background" />

        <div className="mx-auto w-full max-w-6xl px-5 pt-8 pb-12 sm:px-8 md:pb-16">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            All films
          </Link>

          <div className="mt-8 grid gap-8 md:grid-cols-[260px_1fr] md:gap-12">
            <div className="relative mx-auto aspect-2/3 w-52 overflow-hidden rounded-2xl bg-muted shadow-2xl shadow-black/50 ring-1 ring-border sm:w-60 md:mx-0 md:w-full">
              {movie.posterUrl ? (
                <Image
                  src={movie.posterUrl}
                  alt={`${movie.title} poster`}
                  fill
                  priority
                  sizes="(max-width: 768px) 240px, 260px"
                  className="object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center p-4 text-center font-serif text-xl text-muted-foreground">
                  {movie.title}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <p className="text-[0.65rem] font-semibold tracking-[0.24em] text-primary uppercase">J4 MOVIES library</p>
                <h1 className="font-serif text-3xl leading-tight text-balance sm:text-4xl md:text-5xl">{movie.title}</h1>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                {movie.year && <span>{movie.year}</span>}
                <span>Feature film</span>
              </div>

              {movie.overview ? (
                <p className="max-w-2xl text-base leading-relaxed text-foreground/90">{movie.overview}</p>
              ) : (
                <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
                  This title was added to the J4 MOVIES library. Playback and download options appear below.
                </p>
              )}

              <div className="pt-2">
                <Link href={`/downloads?movie=${movie.id}`} className="pill pill-solid">
                  <DownloadIcon aria-hidden="true" className="size-4" /> Download
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <MoviePlayer movieId={movie.id} movieTitle={movie.title} />
    </div>
  )
}
