import { BrowseSection } from '@/components/browse-section'
import { FeaturedHero } from '@/components/featured-hero'
import { LibrarySection } from '@/components/library-section'
import { SeriesBrowseSection } from '@/components/series-browse-section'
import { listMovies } from '@/lib/tmdb'
import type { MovieSummary } from '@/lib/types'
import Link from 'next/link'
import { SearchIcon, PlayIcon } from 'lucide-react'

// Render per request: a build without the TMDB key must not freeze the fallback card.
export const dynamic = 'force-dynamic'

async function getFeaturedMovies(): Promise<MovieSummary[]> {
  try {
    const { data } = await listMovies({ collection: 'trending', page: 1 })
    return data
  } catch (error) {
    console.log(
      '[v0] Featured movie unavailable',
      error instanceof Error ? error.message : error,
    )
    return []
  }
}

export default async function HomePage() {
  const movies = await getFeaturedMovies()
  const featured = movies.find((movie) => movie.backdropUrl && movie.overview.length > 60) ?? movies[0] ?? null

  return (
    <div className="j4-shell j4-glow">
      {featured ? (
        <FeaturedHero movie={featured} sideMovies={movies.filter((movie) => movie.id !== featured.id).slice(0, 3)} />
      ) : (
        <section className="mx-auto mt-5 flex min-h-[330px] w-[calc(100%-2rem)] max-w-[1600px] items-end overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_75%_20%,rgba(229,9,20,.4),transparent_35%),linear-gradient(110deg,#1a1a1a,#050505_70%)] px-6 py-8 sm:min-h-[420px] sm:px-12 sm:py-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-primary">J4 MOVIES</p>
            <h1 className="mt-4 text-4xl font-black leading-tight sm:text-6xl">Your next movie night starts here.</h1>
            <p className="mt-3 text-sm text-white/70 sm:text-base">Featured titles are loading slowly. Search the catalogue or try again.</p>
            <Link href="/search" className="mt-6 inline-flex h-12 items-center gap-2 rounded-md bg-white px-6 text-sm font-bold text-black transition hover:bg-white/85">
              <SearchIcon className="size-4" /> Explore movies <PlayIcon className="size-4 fill-current" />
            </Link>
            <a href="/" className="ml-3 inline-flex h-12 items-center rounded-md border border-white/30 px-5 text-sm font-bold">Retry</a>
          </div>
        </section>
      )}
      <LibrarySection />
      <BrowseSection />
      <SeriesBrowseSection />
    </div>
  )
}
