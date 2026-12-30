import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, StarIcon } from 'lucide-react'
import { MoviePlayer } from '@/components/movie-player'
import { Badge } from '@/components/ui/badge'
import { formatRuntime } from '@/lib/format'
import { getTvDetail, getTvSeason, TmdbError } from '@/lib/tmdb'
import type { TvEpisode } from '@/lib/types'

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

  const seasons = tv.seasons
  const requestedSeason = positiveInteger(query.season, seasons[0]?.seasonNumber ?? 1)
  const selectedSeason = seasons.find((season) => season.seasonNumber === requestedSeason) ?? seasons[0]
  const seasonNumber = selectedSeason?.seasonNumber ?? null

  let episodes: TvEpisode[] = []
  if (seasonNumber !== null) {
    try {
      episodes = await getTvSeason(tvId, seasonNumber)
    } catch (error) {
      if (!(error instanceof TmdbError)) throw error
      episodes = []
    }
  }

  const requestedEpisode = positiveInteger(query.episode, episodes[0]?.episodeNumber ?? 1)
  const episodeNumber = episodes.some((item) => item.episodeNumber === requestedEpisode)
    ? requestedEpisode
    : (episodes[0]?.episodeNumber ?? 1)
  const currentIndex = episodes.findIndex((item) => item.episodeNumber === episodeNumber)
  const episode = currentIndex >= 0 ? episodes[currentIndex] : undefined

  const previousEpisode = currentIndex > 0 ? episodes[currentIndex - 1] : null
  const nextEpisode = currentIndex >= 0 && currentIndex < episodes.length - 1 ? episodes[currentIndex + 1] : null
  const nextSeason =
    !nextEpisode && seasonNumber !== null
      ? seasons.find((season) => season.seasonNumber === seasonNumber + 1)
      : undefined

  const episodeHref = (season: number, number: number) => `/tv/${tvId}?season=${season}&episode=${number}#episodes`
  const episodeRuntime = formatRuntime(episode?.runtime ?? null)

  return (
    <div>
      <section className="relative isolate mx-4 mt-4 max-w-7xl overflow-hidden rounded-3xl border border-border sm:mx-8 xl:mx-auto">
        {tv.backdropUrl && (
          <Image src={tv.backdropUrl} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-70" />
        )}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/85 to-background/40" />
        <div className="mx-auto w-full max-w-6xl px-5 pt-8 pb-12 sm:px-8 md:pb-16">
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-full text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeftIcon aria-hidden="true" className="size-4" /> All titles
          </Link>
          <div className="mt-8 grid gap-8 md:grid-cols-[220px_1fr] md:gap-12">
            <div className="relative mx-auto aspect-2/3 w-52 overflow-hidden rounded-2xl bg-muted shadow-2xl ring-1 ring-border sm:w-60 md:mx-0 md:w-full">
              {tv.posterUrl ? <Image src={tv.posterUrl} alt={`${tv.name} poster`} fill sizes="220px" className="object-cover" /> : null}
            </div>
            <div className="flex flex-col justify-end gap-4">
              <h1 className="font-serif text-3xl leading-tight text-balance sm:text-4xl md:text-5xl">{tv.name}</h1>
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                {tv.year && <span>{tv.year}</span>}
                {tv.numberOfSeasons > 0 && <span>{tv.numberOfSeasons} seasons</span>}
                {tv.numberOfEpisodes > 0 && <span>{tv.numberOfEpisodes} episodes</span>}
                {tv.episodeRuntime && <span>{tv.episodeRuntime} min/episode</span>}
                {tv.rating > 0 && (
                  <span className="inline-flex items-center gap-1 text-foreground">
                    <StarIcon aria-hidden="true" className="size-4 fill-primary text-primary" />
                    {tv.rating.toFixed(1)}
                  </span>
                )}
              </div>
              {tv.genres.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {tv.genres.map((genre) => (
                    <Badge key={genre.id} variant="outline" className="h-9 bg-black/30 px-4">
                      {genre.name}
                    </Badge>
                  ))}
                </div>
              )}
              {tv.overview && <p className="max-w-2xl text-base leading-relaxed text-foreground/90">{tv.overview}</p>}
            </div>
          </div>
        </div>
      </section>

      <section id="episodes" className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-8 sm:px-7">
        {seasons.length > 0 ? (
          <>
            <div className="mb-4">
              <p className="mb-2 text-sm text-muted-foreground">Season</p>
              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Choose a season">
                {seasons.map((season) => (
                  <Link
                    key={season.id}
                    href={episodeHref(season.seasonNumber, 1)}
                    aria-current={season.seasonNumber === seasonNumber ? 'true' : undefined}
                    className={`flex-none rounded-lg border px-4 py-2 text-sm ${
                      season.seasonNumber === seasonNumber
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {season.name}
                  </Link>
                ))}
              </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-xl">
                {selectedSeason?.name ?? `Season ${seasonNumber}`}
                {episodes.length > 0 && <span className="ml-2 text-sm font-sans text-muted-foreground">{episodes.length} episodes</span>}
              </h2>
              <nav aria-label="Episode navigation" className="flex flex-wrap gap-2">
                {previousEpisode && seasonNumber !== null ? (
                  <Link href={episodeHref(seasonNumber, previousEpisode.episodeNumber)} className="inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:border-primary/60 hover:text-foreground">
                    <ChevronLeftIcon aria-hidden="true" className="size-4" />
                    Previous episode
                  </Link>
                ) : null}
                {nextEpisode && seasonNumber !== null ? (
                  <Link href={episodeHref(seasonNumber, nextEpisode.episodeNumber)} className="inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:border-primary/60 hover:text-foreground">
                    Next episode
                    <ChevronRightIcon aria-hidden="true" className="size-4" />
                  </Link>
                ) : null}
                {nextSeason && seasonNumber !== null ? (
                  <Link href={episodeHref(nextSeason.seasonNumber, 1)} className="inline-flex items-center gap-1 rounded-full border border-primary/50 px-4 py-2 text-sm text-primary hover:bg-primary/10">
                    {nextSeason.name}
                    <ChevronRightIcon aria-hidden="true" className="size-4" />
                  </Link>
                ) : null}
              </nav>
            </div>

            {episodes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Episode details for this season are not available from TMDB right now.</p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {episodes.map((item) => {
                  const active = item.episodeNumber === episodeNumber
                  const runtime = formatRuntime(item.runtime)
                  return (
                    <li key={item.id}>
                      <Link
                        href={episodeHref(seasonNumber ?? 1, item.episodeNumber)}
                        aria-current={active ? 'true' : undefined}
                        className={`flex h-full gap-3 rounded-xl border p-2 transition ${
                          active ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/40'
                        }`}
                      >
                        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-32">
                          {item.stillUrl ? (
                            <Image src={item.stillUrl} alt="" fill sizes="128px" className="object-cover" />
                          ) : (
                            <span className="flex size-full items-center justify-center font-serif text-lg text-muted-foreground">
                              {item.episodeNumber}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-semibold ${active ? 'text-primary' : 'text-muted-foreground'}`}>
                            E{item.episodeNumber}
                            {item.airDate ? ` · ${item.airDate}` : ''}
                            {runtime ? ` · ${runtime}` : ''}
                          </p>
                          <p className="truncate text-sm font-medium">{item.name}</p>
                          {item.overview && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.overview}</p>}
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}

            {episode && episode.overview && (
              <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">E{episode.episodeNumber} · {episode.name}</span>
                {episodeRuntime ? ` (${episodeRuntime})` : ''} — {episode.overview}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Season and episode details are not available for this series.</p>
        )}
      </section>

      {tv.cast.length > 0 && (
        <section className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-7">
          <h2 className="mb-5 font-serif text-xl">Top cast</h2>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {tv.cast.map((member) => (
              <li key={member.id} className="flex items-center gap-3">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-muted">
                  {member.profileUrl ? (
                    <Image src={member.profileUrl} alt={member.name} fill sizes="56px" className="object-cover" />
                  ) : (
                    <span className="flex size-full items-center justify-center">{member.name.charAt(0)}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{member.name}</p>
                  {member.character && <p className="truncate text-xs text-muted-foreground">{member.character}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MoviePlayer
        movieId={tvId}
        movieTitle={`${tv.name}${seasonNumber !== null ? ` · S${seasonNumber}E${episodeNumber}` : ''}`}
        mediaType="tv"
        season={seasonNumber ?? 1}
        episode={episodeNumber}
      />
    </div>
  )
}
