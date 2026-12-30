import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeftIcon, ClockIcon, StarIcon, DownloadIcon } from 'lucide-react'
import { LibraryMovieView } from '@/components/library-movie-view'
import { MovieGrid } from '@/components/movie-grid'
import { MoviePlayer } from '@/components/movie-player'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { watchRegion } from '@/lib/config'
import { formatRuntime } from '@/lib/format'
import { getLibraryMovie, libraryMovieToDetail } from '@/lib/library'
import { isCustomMovieId } from '@/lib/media-rules'
import { getMovieDetail, getMovieExtras, TmdbError } from '@/lib/tmdb'
import type { MovieDetail } from '@/lib/types'

type MoviePageProps = {
  params: Promise<{ id: string }>
}

function parseMovieId(raw: string): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export async function generateMetadata({ params }: MoviePageProps): Promise<Metadata> {
  const { id } = await params
  const movieId = parseMovieId(id)
  if (!movieId) return { title: 'Film not found' }

  if (isCustomMovieId(movieId)) {
    const libraryMovie = await getLibraryMovie(movieId)
    if (libraryMovie) {
      return {
        title: libraryMovie.title,
        description: libraryMovie.description
          ? libraryMovie.description.slice(0, 155)
          : `Watch ${libraryMovie.title} on J4 MOVIES.`,
      }
    }
    return { title: 'Film not found' }
  }

  try {
    const movie = await getMovieDetail(movieId)
    return {
      title: movie.title,
      description: movie.overview
        ? movie.overview.slice(0, 155)
        : `Details, cast and similar films for ${movie.title}.`,
    }
  } catch {
    return { title: 'Film' }
  }
}

export default async function MoviePage({ params }: MoviePageProps) {
  const { id } = await params
  const movieId = parseMovieId(id)
  if (!movieId) notFound()

  if (isCustomMovieId(movieId)) {
    const libraryMovie = await getLibraryMovie(movieId)
    if (!libraryMovie) notFound()
    return <LibraryMovieView movie={libraryMovieToDetail(libraryMovie)} />
  }

  let movie: MovieDetail
  try {
    movie = await getMovieDetail(movieId)
  } catch (error) {
    if (error instanceof TmdbError && error.status === 404) {
      const libraryMovie = await getLibraryMovie(movieId)
      if (libraryMovie) return <LibraryMovieView movie={libraryMovieToDetail(libraryMovie)} />
      notFound()
    }
    throw error
  }

  const runtime = formatRuntime(movie.runtime)
  let extras = { trailerUrl: null as string | null, watchLink: null as string | null, watchProviders: [] as string[] }
  try { extras = await getMovieExtras(movie.id, watchRegion()) } catch { /* Metadata extras are optional; the title page remains available. */ }

  return (
    <div>
      <section className="relative isolate mx-4 mt-4 max-w-7xl overflow-hidden rounded-3xl border border-border sm:mx-8 xl:mx-auto">
        {movie.backdropUrl && (
          <Image
            src={movie.backdropUrl}
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover object-center opacity-70"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/85 to-background/40"
        />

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
                <h1 className="font-serif text-3xl leading-tight text-balance sm:text-4xl md:text-5xl">
                  {movie.title}
                </h1>
                {movie.tagline && (
                  <p className="font-serif text-lg text-muted-foreground italic">
                    {movie.tagline}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                {movie.year && <span>{movie.year}</span>}
                {runtime && (
                  <span className="flex items-center gap-1.5">
                    <ClockIcon aria-hidden="true" className="size-4" />
                    {runtime}
                  </span>
                )}
                {movie.rating > 0 && (
                  <span className="flex items-center gap-1.5 text-foreground">
                    <StarIcon aria-hidden="true" className="size-4 fill-primary text-primary" />
                    {movie.rating.toFixed(1)}
                    <span className="text-muted-foreground">
                      ({movie.voteCount.toLocaleString()} votes)
                    </span>
                  </span>
                )}
              </div>

              {movie.genres.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {movie.genres.map((genre) => (
                    <Badge
                      key={genre.id}
                      variant="outline"
                      className="h-9 bg-black/30 px-4"
                    >
                      {genre.name}
                    </Badge>
                  ))}
                </div>
              )}

              {movie.overview && (
                <p className="max-w-2xl text-base leading-relaxed text-foreground/90">
                  {movie.overview}
                </p>
              )}

              {movie.director && (
                <p className="text-sm text-muted-foreground">
                  Directed by <span className="text-foreground">{movie.director}</span>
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

      {(extras.trailerUrl || extras.watchLink) && <section className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-8 sm:px-8 md:grid-cols-2">
        {extras.trailerUrl && <div><h2 className="mb-3 text-lg font-bold">Official trailer</h2><div className="aspect-video overflow-hidden rounded-xl border border-white/10 bg-black"><iframe src={extras.trailerUrl} title={`${movie.title} official trailer`} className="size-full" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div></div>}
        {extras.watchLink && <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5"><h2 className="text-lg font-bold">Where to watch legally</h2><p className="mt-2 text-sm text-white/60">Streaming availability in your region, supplied by TMDB. Check the provider for current terms and availability.</p>{extras.watchProviders.length > 0 && <p className="mt-3 text-sm">{extras.watchProviders.join(' · ')}</p>}<a href={extras.watchLink} target="_blank" rel="noreferrer" className="pill pill-solid mt-5">View legal options</a><p className="mt-3 text-xs text-white/40">Availability data: TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></div>}
      </section>}

      {movie.cast.length > 0 && (
        <section className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
          <h2 className="pb-5 font-serif text-lg">Cast</h2>
          <ul className="panel flex gap-5 overflow-x-auto p-5">
            {movie.cast.map((member) => (
              <li
                key={member.id}
                className="flex w-24 flex-none flex-col items-center gap-2 text-center"
              >
                <div className="relative size-20 overflow-hidden rounded-full bg-muted ring-1 ring-border">
                  {member.profileUrl ? (
                    <Image
                      src={member.profileUrl}
                      alt={member.name}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex size-full items-center justify-center font-serif text-2xl text-muted-foreground"
                    >
                      {member.name.charAt(0)}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm leading-tight font-medium">{member.name}</p>
                  {member.character && (
                    <p className="text-xs text-muted-foreground">{member.character}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {movie.similar.length > 0 && (
        <section className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
          <Separator className="mb-10" />
          <h2 className="pb-6 font-serif text-lg">If you liked this</h2>
          <MovieGrid movies={movie.similar} />
        </section>
      )}
    </div>
  )
}
