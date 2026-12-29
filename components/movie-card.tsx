import Image from 'next/image'
import Link from 'next/link'
import { StarIcon } from 'lucide-react'
import type { MovieSummary } from '@/lib/types'

export function MovieCard({
  movie,
  priority = false,
}: {
  movie: MovieSummary
  priority?: boolean
}) {
  return (
    <article className="group">
      <Link
        href={`/movies/${movie.id}`}
        className="flex flex-col gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="relative aspect-2/3 overflow-hidden rounded-xl bg-muted ring-1 ring-primary/15 transition duration-300 group-hover:ring-primary/60">
          {movie.posterUrl ? (
            <Image
              src={movie.posterUrl}
              alt={`${movie.title} poster`}
              fill
              priority={priority}
              sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 220px"
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex size-full items-center justify-center p-4 text-center font-serif text-lg text-muted-foreground">
              {movie.title}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-0.5 px-0.5">
          {movie.rating > 0 && <p className="flex items-center gap-1 text-xs text-muted-foreground"><StarIcon aria-hidden="true" className="size-3" />{movie.rating.toFixed(1)}</p>}
          <h3 className="font-sans text-sm leading-snug font-semibold text-balance transition-colors group-hover:text-primary">
            {movie.title}
          </h3>
        </div>
      </Link>
    </article>
  )
}
