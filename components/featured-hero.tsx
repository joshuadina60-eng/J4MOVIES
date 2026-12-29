import Image from 'next/image'
import Link from 'next/link'
import { PlayIcon } from 'lucide-react'
import type { MovieSummary } from '@/lib/types'

export function FeaturedHero({ movie, sideMovies = [] }: { movie: MovieSummary; sideMovies?: MovieSummary[] }) {
  return (
    <section className="mx-auto grid w-full max-w-7xl gap-6 px-5 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Link href={`/movies/${movie.id}`} className="relative isolate flex min-h-[300px] items-end justify-between gap-4 overflow-hidden rounded-3xl bg-muted p-6 md:min-h-[380px] md:p-9">
        {movie.backdropUrl && <Image src={movie.backdropUrl} alt="" fill priority sizes="(max-width: 1024px) 100vw, 900px" className="-z-20 object-cover" />}
        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 to-transparent" />
        <div>
          <p className="text-sm">{movie.year}</p>
          <h1 className="mt-1 font-serif text-3xl text-balance md:text-4xl">{movie.title}</h1>
          {movie.rating > 0 && <p className="mt-2 text-sm">★ {movie.rating.toFixed(1)}</p>}
        </div>
        <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/30 backdrop-blur-md md:w-28"><PlayIcon aria-hidden="true" className="size-8" /></span>
      </Link>
      <aside className="flex flex-col gap-4">
        <h2 className="font-serif text-lg">Popular now</h2>
        {sideMovies.map((item) => (
          <Link key={item.id} href={`/movies/${item.id}`} className="flex items-center gap-4">
            <div className="relative flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
              {item.backdropUrl && <Image src={item.backdropUrl} alt="" fill sizes="128px" className="object-cover" />}
              <span className="relative rounded-full bg-black/55 p-2"><PlayIcon aria-hidden="true" className="size-4" /></span>
            </div>
            <div className="min-w-0"><p className="truncate">{item.title}</p><p className="mt-2 text-xs text-muted-foreground">★ {item.rating.toFixed(1)}</p></div>
          </Link>
        ))}
      </aside>
    </section>
  )
}
