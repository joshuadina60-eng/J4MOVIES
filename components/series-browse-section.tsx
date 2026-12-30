'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { RotateCwIcon } from 'lucide-react'
import { MovieCard } from '@/components/movie-card'
import { Button } from '@/components/ui/button'
import type { CountriesResponse, GenresResponse, TvListResponse } from '@/lib/types'

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const body = await response.json()
  if (!response.ok) throw new Error(body?.error?.message ?? 'Request failed')
  return body as T
}

function seriesUrl(collection: string, genre: number | null, country: string | null) {
  const params = new URLSearchParams({ collection, page: '1' })
  if (genre) params.set('genre', String(genre))
  if (country) params.set('country', country)
  return `/api/series?${params}`
}

function SeriesRail({ title, data, loading, error, onRetry }: {
  title: string
  data?: TvListResponse
  loading: boolean
  error?: Error
  onRetry: () => void
}) {
  return (
    <section className="mb-9">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xl font-bold sm:text-2xl"><span className="h-6 w-1 rounded-full bg-primary" />{title}</h3>
        <div className="flex gap-2">
          {[-1, 1].map(direction => <button
            key={direction}
            aria-label={`Scroll ${title} ${direction < 0 ? 'left' : 'right'}`}
            className="flex size-9 items-center justify-center rounded-full border border-white/30 text-xl hover:bg-white/15"
            onClick={event => {
              const rail = event.currentTarget.closest('section')?.querySelector('[data-rail]')
              rail?.scrollBy({ left: direction * rail.clientWidth * 0.8, behavior: 'smooth' })
            }}
          >{direction < 0 ? '‹' : '›'}</button>)}
        </div>
      </div>
      {error ? <div className="flex min-h-14 items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-4 text-sm text-white/65">
        <span>Series are temporarily unavailable.</span>
        <Button variant="outline" size="sm" onClick={onRetry}><RotateCwIcon data-icon="inline-start"/> Retry</Button>
      </div> : loading || !data ? <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 7 }, (_, index) => <div key={index} className="aspect-[4/3] min-w-36 animate-pulse rounded-lg bg-muted sm:min-w-44" />)}
      </div> : data.data.length ? <div data-rail className="grid grid-flow-col auto-cols-[minmax(145px,1fr)] gap-3 overflow-x-auto px-1 pb-4 sm:auto-cols-[minmax(175px,1fr)] sm:gap-4">
        {data.data.slice(0, 14).map((series, index) => <MovieCard key={series.id} movie={series} priority={index < 4} landscape />)}
      </div> : <p className="py-8 text-sm text-muted-foreground">No series found.</p>}
    </section>
  )
}

export function SeriesBrowseSection() {
  const [genre, setGenre] = useState<number | null>(null)
  const [country, setCountry] = useState<string | null>(null)
  const { data: genreData } = useSWR<GenresResponse>('/api/series/genres', fetcher)
  const { data: countryData } = useSWR<CountriesResponse>('/api/countries', fetcher)
  const animationGenre = genreData?.data.find(item => /animation/i.test(item.name))?.id
  const trending = useSWR<TvListResponse>(seriesUrl('trending', genre, country), fetcher)
  const popular = useSWR<TvListResponse>(seriesUrl('popular', genre, country), fetcher)
  const airing = useSWR<TvListResponse>(seriesUrl('on_the_air', genre, country), fetcher)
  const anime = useSWR<TvListResponse>(
    animationGenre ? seriesUrl('popular', animationGenre, 'JP') : null,
    fetcher,
  )
  const genres = genreData?.data ?? []
  const countries = countryData?.data ?? []

  return (
    <section id="series" className="mx-auto w-full max-w-[1600px] scroll-mt-24 px-4 py-8 sm:px-7">
      <div className="mb-7 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold sm:text-2xl">Series &amp; anime</h2>
          <label className="flex w-full items-center gap-3 text-sm text-white/70 sm:w-auto">
            <span className="shrink-0">Country</span>
            <select
              aria-label="Filter series by country"
              value={country ?? ''}
              onChange={event => setCountry(event.target.value || null)}
              className="h-10 w-full min-w-0 rounded-full border border-white/25 bg-[#111] px-4 text-white outline-none focus:border-white/70 sm:w-auto sm:min-w-48"
            >
              <option value="">All countries</option>
              {countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter series by genre">
          <Button size="sm" variant={genre === null ? 'secondary' : 'outline'} className="h-10 flex-none rounded-full px-5" onClick={() => setGenre(null)}>All series</Button>
          {genres.map(item => <Button key={item.id} size="sm" variant={genre === item.id ? 'secondary' : 'outline'} className="h-10 flex-none rounded-full px-5" onClick={() => setGenre(genre === item.id ? null : item.id)}>{item.name}</Button>)}
        </div>
      </div>
      <SeriesRail title="Trending series" data={trending.data} loading={trending.isLoading} error={trending.error} onRetry={() => void trending.mutate()} />
      <SeriesRail title="Popular series" data={popular.data} loading={popular.isLoading} error={popular.error} onRetry={() => void popular.mutate()} />
      <SeriesRail title="On the air" data={airing.data} loading={airing.isLoading} error={airing.error} onRetry={() => void airing.mutate()} />
      {animationGenre && <SeriesRail title="Anime & Japanese animation" data={anime.data} loading={anime.isLoading} error={anime.error} onRetry={() => void anime.mutate()} />}
    </section>
  )
}
