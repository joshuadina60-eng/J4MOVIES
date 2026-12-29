import { BrowseSection } from '@/components/browse-section'
import { FeaturedHero } from '@/components/featured-hero'
import { listMovies } from '@/lib/tmdb'
import type { MovieSummary } from '@/lib/types'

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
    <>
      {featured && <FeaturedHero movie={featured} sideMovies={movies.filter((movie) => movie.id !== featured.id).slice(0, 3)} />}
      <BrowseSection />
    </>
  )
}
