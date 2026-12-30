'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { RotateCwIcon } from 'lucide-react'
import { MovieCard } from '@/components/movie-card'
import { Button } from '@/components/ui/button'
import type { CountriesResponse, GenresResponse, MovieListResponse } from '@/lib/types'

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const body = await response.json()
  if (!response.ok) throw new Error(body?.error?.message ?? 'Request failed')
  return body as T
}

function listUrl(collection: string, genre: number | null, country: string | null) {
  const params = new URLSearchParams({ collection, page: '1' })
  if (genre) params.set('genre', String(genre))
  if (country) params.set('country', country)
  return `/api/movies?${params.toString()}`
}

function MovieRail({ title, data, loading, error, onRetry, id }: { title: string; id?: string; data?: MovieListResponse; loading: boolean; error?: Error; onRetry: () => void }) {
  return (
    <section id={id} className="mb-10 scroll-mt-28">
      <div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl"><span className="h-6 w-1 rounded-full bg-primary" />{title}</h2><div className="flex gap-2">{[-1, 1].map((d) => <button key={d} aria-label={`Scroll ${title} ${d < 0 ? 'left' : 'right'}`} className="flex size-9 items-center justify-center rounded-full border border-white/30 text-xl hover:bg-white/15" onClick={(e) => { const r = e.currentTarget.closest('section')?.querySelector('[data-rail]'); r?.scrollBy({ left: d * r.clientWidth * 0.8, behavior: 'smooth' }) }}>{d < 0 ? '‹' : '›'}</button>)}</div></div>
      {error ? <div className="flex min-h-14 items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-4 text-sm text-white/65"><span>Titles are temporarily unavailable.</span><Button variant="outline" size="sm" onClick={onRetry}><RotateCwIcon data-icon="inline-start"/> Retry</Button></div> : loading || !data ? <div className="flex gap-4 overflow-hidden">{Array.from({length:7},(_,i)=><div key={i} className="aspect-[4/3] min-w-36 animate-pulse rounded-lg bg-muted sm:min-w-44" />)}</div> : data.data.length ? <div data-rail className="grid grid-flow-col auto-cols-[minmax(145px,1fr)] gap-3 overflow-x-auto px-1 pb-4 sm:auto-cols-[minmax(175px,1fr)] sm:gap-4">{data.data.slice(0,14).map((movie,index)=><MovieCard key={movie.id} movie={movie} priority={index<4} landscape/>)}</div> : <p className="py-8 text-sm text-muted-foreground">No titles found.</p>}
    </section>
  )
}

export function BrowseSection() {
  const [genre, setGenre] = useState<number | null>(null)
  const [country, setCountry] = useState<string | null>(null)
  const { data: genreData } = useSWR<GenresResponse>('/api/genres', fetcher)
  const { data: countryData } = useSWR<CountriesResponse>('/api/countries', fetcher)
  const trending = useSWR<MovieListResponse>(listUrl('trending', genre, country), fetcher)
  const popular = useSWR<MovieListResponse>(listUrl('popular', genre, country), fetcher)
  const latest = useSWR<MovieListResponse>(listUrl('now_playing', genre, country), fetcher)
  const upcoming = useSWR<MovieListResponse>(listUrl('upcoming', genre, country), fetcher)
  const genres = genreData?.data ?? []
  const countries = countryData?.data.filter(item => item.code !== 'US') ?? []

  return (
    <section id="browse" className="mx-auto w-full max-w-[1600px] scroll-mt-20 px-4 py-3 sm:px-7 sm:py-5">
      <div className="mb-7 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-bold">Find by genre</h2>
          <label className="flex w-full items-center gap-3 text-sm text-white/70 sm:w-auto">
            <span className="shrink-0">Country</span>
            <select
              aria-label="Filter movies by country"
              value={country ?? ''}
              onChange={event => setCountry(event.target.value || null)}
              className="h-10 w-full min-w-0 rounded-full border border-white/25 bg-[#111] px-4 text-white outline-none focus:border-white/70 sm:w-auto sm:min-w-56"
            >
              <option value="">All countries</option>
              <option value="US">Hollywood (United States)</option>
              {countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by genre">
          <Button size="sm" variant={genre === null ? 'secondary' : 'outline'} className="h-10 flex-none rounded-full px-5" onClick={() => setGenre(null)}>All genres</Button>
          {genres.map((item)=><Button key={item.id} size="sm" variant={genre === item.id ? 'secondary' : 'outline'} className="h-10 flex-none rounded-full px-5" onClick={() => setGenre(genre === item.id ? null : item.id)}>{item.name}</Button>)}
        </div>
      </div>
      <MovieRail title="Trending" data={trending.data} loading={trending.isLoading} error={trending.error} onRetry={() => void trending.mutate()} />
      <MovieRail title="Popular" data={popular.data} loading={popular.isLoading} error={popular.error} onRetry={() => void popular.mutate()} />
      <MovieRail title="Now Playing" data={latest.data} loading={latest.isLoading} error={latest.error} onRetry={() => void latest.mutate()} />
      <MovieRail id="new-releases" title="New Releases" data={upcoming.data} loading={upcoming.isLoading} error={upcoming.error} onRetry={() => void upcoming.mutate()} />
    </section>
  )
}
