'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { ClapperboardIcon, RotateCwIcon } from 'lucide-react'
import { MovieCard } from '@/components/movie-card'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import type { GenresResponse, MovieListResponse } from '@/lib/types'

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const body = await response.json()
  if (!response.ok) throw new Error(body?.error?.message ?? 'Request failed')
  return body as T
}

function listUrl(collection: string, genre: number | null) {
  const params = new URLSearchParams({ collection, page: '1' })
  if (genre) params.set('genre', String(genre))
  return `/api/movies?${params.toString()}`
}

function MovieRail({ title, data, loading, error, onRetry }: { title: string; data?: MovieListResponse; loading: boolean; error?: Error; onRetry: () => void }) {
  return (
    <section className="mb-10">
      <div className="mb-4 flex items-center justify-between"><h2 className="font-serif text-lg">{title}</h2><div className="flex gap-2">{[-1, 1].map((d) => <button key={d} aria-label={`Scroll ${title} ${d < 0 ? 'left' : 'right'}`} className="size-10 rounded-full border border-border hover:bg-white/10" onClick={(e) => { const r = e.currentTarget.closest('section')?.querySelector('[data-rail]'); r?.scrollBy({ left: d * r.clientWidth * 0.8, behavior: 'smooth' }) }}>{d < 0 ? '‹' : '›'}</button>)}</div></div>
      {error ? <Empty className="border border-dashed border-border py-8"><EmptyHeader><EmptyMedia variant="icon"><ClapperboardIcon /></EmptyMedia><EmptyTitle>Couldn&apos;t load {title.toLowerCase()}</EmptyTitle><EmptyDescription>{error.message}</EmptyDescription></EmptyHeader><Button variant="outline" size="sm" onClick={onRetry}><RotateCwIcon data-icon="inline-start"/> Try again</Button></Empty> : loading || !data ? <div className="flex gap-4 overflow-hidden">{Array.from({length:7},(_,i)=><div key={i} className="h-56 min-w-32 animate-pulse rounded-xl bg-muted sm:h-64 sm:min-w-36" />)}</div> : data.data.length ? <div data-rail className="grid grid-flow-col auto-cols-[minmax(125px,1fr)] gap-3 overflow-x-auto pb-3 sm:auto-cols-[minmax(145px,1fr)] sm:gap-4">{data.data.slice(0,14).map((movie,index)=><MovieCard key={movie.id} movie={movie} priority={index<4}/>)}</div> : <p className="py-8 text-sm text-muted-foreground">No titles found in this collection.</p>}
    </section>
  )
}

export function BrowseSection() {
  const [genre, setGenre] = useState<number | null>(null)
  const { data: genreData } = useSWR<GenresResponse>('/api/genres', fetcher)
  const trending = useSWR<MovieListResponse>(listUrl('trending', genre), fetcher)
  const latest = useSWR<MovieListResponse>(listUrl('now_playing', genre), fetcher)
  const genres = genreData?.data.slice(0, 10) ?? []

  return (
    <section id="browse" className="mx-auto w-full max-w-7xl scroll-mt-20 px-5 py-8 sm:px-8">
      <div className="mb-7 flex flex-col gap-4">
        <h2 className="font-serif text-sm">Find by genre</h2>
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by genre">
          <Button size="sm" variant={genre === null ? 'secondary' : 'outline'} className="h-10 flex-none rounded-full px-5" onClick={() => setGenre(null)}>All genres</Button>
          {genres.map((item)=><Button key={item.id} size="sm" variant={genre === item.id ? 'secondary' : 'outline'} className="h-10 flex-none rounded-full px-5" onClick={() => setGenre(genre === item.id ? null : item.id)}>{item.name}</Button>)}
        </div>
      </div>
      <MovieRail title="Trending" data={trending.data} loading={trending.isLoading} error={trending.error} onRetry={() => void trending.mutate()} />
      <MovieRail title="New" data={latest.data} loading={latest.isLoading} error={latest.error} onRetry={() => void latest.mutate()} />
    </section>
  )
}
