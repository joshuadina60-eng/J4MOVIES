import Image from 'next/image'
import Link from 'next/link'
import { PlayIcon, StarIcon } from 'lucide-react'
import type { MovieSummary } from '@/lib/types'

export function FeaturedHero({ movie, sideMovies = [] }: { movie: MovieSummary; sideMovies?: MovieSummary[] }) {
  return (
    <section className="mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-5 px-4 pt-5 sm:px-7 lg:grid-cols-[minmax(0,1fr)_330px]">
      <Link href={`/movies/${movie.id}`} className="group relative isolate flex min-h-[340px] min-w-0 items-end justify-between gap-4 overflow-hidden rounded-3xl bg-[#151515] p-6 sm:min-h-[390px] sm:p-9 lg:min-h-[440px]">
        {movie.backdropUrl && <Image src={movie.backdropUrl} alt="" fill priority sizes="(max-width: 1024px) 100vw, 1100px" className="-z-20 object-cover transition-transform duration-700 group-hover:scale-[1.03]" />}
        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-black/80 via-black/25 to-transparent" />
        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-transparent to-black/10" />
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">FEATURED</p>
          <p className="mt-5 text-sm font-medium text-white/80">{movie.year || 'Featured film'}</p>
          <h1 className="mt-1 text-4xl font-black leading-tight text-balance sm:text-5xl lg:text-6xl">{movie.title}</h1>
          {movie.overview && <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">{movie.overview}</p>}
          {movie.rating > 0 && <p className="mt-4 flex items-center gap-1.5 text-sm"><StarIcon className="size-4 fill-primary text-primary" /> {movie.rating.toFixed(1)} <span className="text-white/70">· Movie</span></p>}
          <span className="mt-6 inline-flex h-12 items-center gap-2 rounded-md bg-white px-6 text-sm font-bold text-black transition group-hover:bg-white/85"><PlayIcon className="size-5 fill-current" /> Play</span>
        </div>
        <span aria-hidden="true" className="absolute bottom-6 right-6 hidden size-14 items-center justify-center rounded-full border border-white/70 bg-black/30 text-white backdrop-blur transition group-hover:scale-110 sm:flex"><PlayIcon className="ml-1 size-7 fill-current" /></span>
      </Link>
      <aside className="flex min-w-0 flex-col gap-3">
        <h2 className="flex items-center gap-2 text-base font-bold"><span className="h-5 w-1 rounded-full bg-primary" />Now watching</h2>
        {sideMovies.map((item) => (
          <Link key={item.id} href={`/movies/${item.id}`} className="group flex min-w-0 items-center gap-3 rounded-xl p-1 transition hover:bg-white/5">
            <div className="relative flex h-[76px] w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
              {item.backdropUrl && <Image src={item.backdropUrl} alt="" fill sizes="128px" className="object-cover transition group-hover:scale-105" />}
              <span className="relative rounded-full bg-black/65 p-2"><PlayIcon aria-hidden="true" className="size-4 fill-current" /></span>
            </div>
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{item.title}</p><p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><StarIcon className="size-3 fill-current" /> {item.rating.toFixed(1)} · {item.year || 'Movie'}</p></div>
          </Link>
        ))}
      </aside>
    </section>
  )
}
