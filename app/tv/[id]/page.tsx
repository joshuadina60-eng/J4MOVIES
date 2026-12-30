import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeftIcon, StarIcon } from 'lucide-react'
import { MoviePlayer } from '@/components/movie-player'
import { Badge } from '@/components/ui/badge'
import { getTvDetail, getTvSeason, TmdbError } from '@/lib/tmdb'

type TvPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ season?: string; episode?: string }>
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

export async function generateMetadata({ params }: TvPageProps): Promise<Metadata> {
  const { id } = await params
  const tvId = positiveInteger(id, 0)
  if (!tvId) return { title: 'Series not found' }
  try {
    const tv = await getTvDetail(tvId)
    return { title: tv.name, description: tv.overview.slice(0, 155) }
  } catch {
    return { title: 'Series' }
  }
}

export default async function TvPage({ params, searchParams }: TvPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const tvId = positiveInteger(id, 0)
  if (!tvId) notFound()

  let tv
  try {
    tv = await getTvDetail(tvId)
  } catch (error) {
    if (error instanceof TmdbError && error.status === 404) notFound()
    throw error
  }

  const requestedSeason = positiveInteger(query.season, tv.seasons[0]?.seasonNumber ?? 1)
  const selectedSeason = tv.seasons.find(season => season.seasonNumber === requestedSeason) ?? tv.seasons[0]
  const seasonNumber = selectedSeason?.seasonNumber ?? 1
  const episodes = await getTvSeason(tvId, seasonNumber)
  const requestedEpisode = positiveInteger(query.episode, 1)
  const episodeNumber = episodes.some(episode => episode.episodeNumber === requestedEpisode)
    ? requestedEpisode
    : episodes[0]?.episodeNumber ?? 1
  const episode = episodes.find(item => item.episodeNumber === episodeNumber)

  return (
    <div>
      <section className="relative isolate mx-4 mt-4 max-w-7xl overflow-hidden rounded-3xl border border-border sm:mx-8 xl:mx-auto">
        {tv.backdropUrl && (
          <Image src={tv.backdropUrl} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-70" />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/85 to-background/40" />
        <div className="mx-auto w-full max-w-6xl px-5 pt-8 pb-12 sm:px-8 md:pb-16">
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-full text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeftIcon className="size-4" />             All titles
          </Link>
          <div className="mt-8 grid gap-8 md:grid-cols-[220px_1fr] md:gap-12">
            <div className="relative mx-auto aspect-2/3 w-52 overflow-hidden rounded-2xl bg-muted shadow-2xl ring-1 ring-border sm:w-60 md:mx-0 md:w-full">
              {tv.posterUrl ? <Image src={tv.posterUrl} alt={`${tv.name} poster`} fill sizes="220px" className="object-cover" /> : null}
            </div>
            <div className="flex flex-col justify-end gap-4">
              <h1 className="font-serif text-3xl leading-tight sm:text-4xl md:text-5xl">{tv.name}</h1>
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                {tv.year && <span>{tv.year}</span>}
                {tv.numberOfSeasons > 0 && <span>{tv.numberOfSeasons} seasons</span>}
                {tv.numberOfEpisodes > 0 && <span>{tv.numberOfEpisodes} episodes</span>}
                {tv.episodeRuntime && <span>{tv.episodeRuntime} min/episode</span>}
                {tv.rating > 0 && <span className="inline-flex items-center gap-1 text-foreground"><StarIcon className="size-4 fill-primary text-primary" />{tv.rating.toFixed(1)}</span>}
              </div>
              {tv.genres.length > 0 && <div className="flex flex-wrap gap-2">{tv.genres.map(genre => <Badge key={genre.id} variant="outline" className="h-9 bg-black/30 px-4">{genre.name}</Badge>)}</div>}
              {tv.overview && <p className="max-w-2xl text-base leading-relaxed text-foreground/90">{tv.overview}</p>}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-7">
        <div className="mb-4">
          <p className="mb-2 text-sm text-muted-foreground">Season</p>
          <div className="flex gap-2 overflow-x-auto">
            {tv.seasons.map(season => (
              <Link key={season.id} href={`/tv/${tvId}?season=${season.seasonNumber}&episode=1`} className={`rounded-lg border px-4 py-2 text-sm ${season.seasonNumber === seasonNumber ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
                {season.name}
              </Link>
            ))}
          </div>
        </div>
        <noscript>Enable JavaScript to change seasons and episodes.</noscript>
        <div className="mb-4 flex gap-2 overflow-x-auto">
          {episodes.map(item => (
            <Link key={item.id} href={`/tv/${tvId}?season=${seasonNumber}&episode=${item.episodeNumber}`} className={`min-w-36 rounded-lg border px-3 py-2 text-sm ${item.episodeNumber === episodeNumber ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
              E{item.episodeNumber} · {item.name}
            </Link>
          ))}
        </div>
        {episode?.overview && <p className="mb-5 max-w-3xl text-sm text-muted-foreground">{episode.overview}</p>}
      </section>

      {tv.cast.length > 0 && <section className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-7"><h2 className="mb-5 font-serif text-xl">Top cast</h2><ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{tv.cast.map(member => <li key={member.id} className="flex items-center gap-3"><div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-muted">{member.profileUrl ? <Image src={member.profileUrl} alt={member.name} fill sizes="56px" className="object-cover" /> : <span className="flex size-full items-center justify-center">{member.name.charAt(0)}</span>}</div><div className="min-w-0"><p className="truncate text-sm font-medium">{member.name}</p>{member.character && <p className="truncate text-xs text-muted-foreground">{member.character}</p>}</div></li>)}</ul></section>}

      <MoviePlayer
        movieId={tvId}
        movieTitle={`${tv.name} · S${seasonNumber}E${episodeNumber}`}
        mediaType="tv"
        season={seasonNumber}
        episode={episodeNumber}
      />
    </div>
  )
}
