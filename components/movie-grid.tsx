import { MovieCard } from '@/components/movie-card'
import { Skeleton } from '@/components/ui/skeleton'
import type { MovieSummary, TvSummary } from '@/lib/types'

const GRID_CLASSES = 'grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6 xl:grid-cols-7'

export function MovieGrid({ movies }: { movies: (MovieSummary | TvSummary)[] }) {
  return (
    <div className={GRID_CLASSES}>
      {movies.map((movie, index) => (
        <MovieCard key={`${'name' in movie ? 'tv' : 'movie'}-${movie.id}`} movie={movie} priority={index < 5} />
      ))}
    </div>
  )
}

export function MovieGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className={GRID_CLASSES} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="aspect-2/3 w-full rounded-xl" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      ))}
    </div>
  )
}
