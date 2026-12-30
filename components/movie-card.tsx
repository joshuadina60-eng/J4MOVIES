import Image from 'next/image'
import Link from 'next/link'
import { PlayIcon, StarIcon } from 'lucide-react'
import type { MovieSummary, TvSummary } from '@/lib/types'
import { MyListToggle } from '@/components/my-list-toggle'

export function MovieCard({
  movie,
  priority = false,
  landscape = false,
}: {
  movie: MovieSummary | TvSummary
  priority?: boolean
  landscape?: boolean
}) {
  const isSeries = 'name' in movie
  const title = isSeries ? movie.name : movie.title
  const imageUrl = landscape ? movie.backdropUrl || movie.posterUrl : movie.posterUrl

  return (
    <article className="group">
      <div className="relative">
      <Link
        href={isSeries ? `/tv/${movie.id}` : `/movies/${movie.id}`}
        className="flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className={`relative overflow-hidden rounded-lg bg-muted ring-1 ring-white/10 transition duration-300 group-hover:z-10 group-hover:scale-[1.04] group-hover:ring-white/50 ${landscape ? 'aspect-[4/3]' : 'aspect-2/3'}`}>
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={`${title} ${landscape ? 'backdrop' : 'poster'}`}
              fill
              priority={priority}
              sizes={landscape ? '(max-width: 640px) 44vw, 190px' : '(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 220px'}
              className="object-cover transition-transform duration-500 ease-out"
            />
          ) : (
            <div className="flex size-full items-center justify-center p-4 text-center font-serif text-lg text-muted-foreground">
              {title}
            </div>
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/45 group-hover:opacity-100">
            <span className="flex size-12 items-center justify-center rounded-full bg-white text-black shadow-xl"><PlayIcon className="ml-0.5 size-5 fill-current" /></span>
          </div>
          {movie.rating > 0 && <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-1 text-[0.65rem] font-semibold text-white">★ {movie.rating.toFixed(1)}</span>}
        </div>
        <div className="flex flex-col gap-0.5 px-0.5">
          <h3 className="font-sans text-sm leading-snug font-semibold text-balance transition-colors group-hover:text-primary">
            {title}
          </h3>
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><StarIcon aria-hidden="true" className="size-3 fill-current" />{movie.rating ? movie.rating.toFixed(1) : 'New'}{landscape && ' IMDb'}{movie.year && ` · ${movie.year}`}</p>
        </div>
      </Link>
      <MyListToggle movie={movie} />
      </div>
    </article>
  )
}
