import Image from 'next/image'
import Link from 'next/link'
import { StarIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { MovieSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

export function FeaturedHero({ movie }: { movie: MovieSummary }) {
  return (
    <section className="relative isolate overflow-hidden border-b border-border/70">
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
        className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/75 to-background/25"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-r from-background via-background/55 to-transparent"
      />

      <div className="mx-auto flex min-h-[540px] w-full max-w-6xl flex-col justify-end px-5 pt-24 pb-14 sm:px-8 md:min-h-[620px] md:pb-20">
        <div className="flex max-w-2xl flex-col gap-5">
          <p className="flex items-center gap-2 text-xs font-medium tracking-[0.2em] text-primary uppercase">
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-accent" />
            Trending this week
          </p>
          <h1 className="font-serif text-5xl leading-[0.95] font-bold text-balance sm:text-6xl md:text-7xl">
            {movie.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {movie.year && <span>{movie.year}</span>}
            {movie.rating > 0 && (
              <span className="flex items-center gap-1.5 text-foreground">
                <StarIcon aria-hidden="true" className="size-4 fill-primary text-primary" />
                {movie.rating.toFixed(1)}
              </span>
            )}
          </div>
          {movie.overview && (
            <p className="line-clamp-3 max-w-xl text-base leading-relaxed text-foreground/85">
              {movie.overview}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={`/movies/${movie.id}`}
              className={cn(buttonVariants({ size: 'lg' }), 'h-10 rounded-full px-5')}
            >
              View film
            </Link>
            <Link
              href="#browse"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'lg' }),
                'h-10 rounded-full bg-background/40 px-5 backdrop-blur-sm hover:bg-background/70',
              )}
            >
              Browse the catalog
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
