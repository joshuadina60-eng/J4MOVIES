import { ApiCallout } from '@/components/api-callout'
import { BrowseSection } from '@/components/browse-section'
import { FeaturedHero } from '@/components/featured-hero'
import { listMovies } from '@/lib/tmdb'
import type { MovieSummary } from '@/lib/types'

async function getFeaturedMovie(): Promise<MovieSummary | null> {
  try {
    const { data } = await listMovies({ collection: 'trending', page: 1 })
    return (
      data.find((movie) => movie.backdropUrl && movie.overview.length > 60) ??
      data[0] ??
      null
    )
  } catch (error) {
    console.log(
      '[v0] Featured movie unavailable',
      error instanceof Error ? error.message : error,
    )
    return null
  }
}

export default async function HomePage() {
  const featured = await getFeaturedMovie()

  return (
    <>
      {featured && <FeaturedHero movie={featured} />}
      <BrowseSection />
      <ApiCallout />
    </>
  )
}
