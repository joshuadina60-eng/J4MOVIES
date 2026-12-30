import Link from 'next/link'
import { MovieCard } from '@/components/movie-card'
import { libraryMovieToSummary, listLibraryMovies } from '@/lib/library'

/**
 * Home-page rail for titles administrators added because the primary
 * catalogue does not carry them. Renders nothing when there are none, so the
 * default catalogue never depends on admin uploads.
 */
export async function LibrarySection() {
  const movies = await listLibraryMovies()
  if (movies.length === 0) return null

  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-7" aria-labelledby="library-heading">
      <div className="mb-4 flex items-end justify-between gap-4 border-b border-primary/20 pb-3">
        <div>
          <p className="text-[0.65rem] font-semibold tracking-[0.24em] text-primary uppercase">J4 MOVIES</p>
          <h2 id="library-heading" className="mt-1 font-serif text-2xl font-semibold sm:text-3xl">
            Added to the library
          </h2>
        </div>
        <Link
          href="/browse"
          className="text-sm text-muted-foreground transition hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Browse all
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {movies.map((movie, index) => (
          <MovieCard key={movie.id} movie={libraryMovieToSummary(movie)} priority={index < 2} />
        ))}
      </div>
    </section>
  )
}
