'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { ClapperboardIcon, RotateCwIcon } from 'lucide-react'
import { MovieGrid, MovieGridSkeleton } from '@/components/movie-grid'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Collection, GenresResponse, MovieListResponse } from '@/lib/types'

const COLLECTION_TABS: { value: Collection; label: string }[] = [
  { value: 'trending', label: 'Trending' },
  { value: 'popular', label: 'Popular' },
  { value: 'top_rated', label: 'Top rated' },
  { value: 'now_playing', label: 'In theatres' },
  { value: 'upcoming', label: 'Upcoming' },
]

const VISIBLE_GENRE_COUNT = 10

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const body = await response.json()
  if (!response.ok) {
    throw new Error(body?.error?.message ?? 'Request failed')
  }
  return body as T
}

function buildListUrl(collection: Collection, genre: number | null) {
  const params = new URLSearchParams({ collection, page: '1' })
  if (genre) params.set('genre', String(genre))
  return `/api/movies?${params.toString()}`
}

function GenreChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? 'default' : 'outline'}
      aria-pressed={active}
      onClick={onClick}
      className="flex-none rounded-full px-3.5"
    >
      {children}
    </Button>
  )
}

export function BrowseSection() {
  const [collection, setCollection] = useState<Collection>('trending')
  const [genre, setGenre] = useState<number | null>(null)

  const listKey = buildListUrl(collection, genre)
  const { data: genreData } = useSWR<GenresResponse>('/api/genres', fetcher)
  const { data, error, isLoading, mutate } = useSWR<MovieListResponse>(listKey, fetcher)

  const genres = genreData?.data.slice(0, VISIBLE_GENRE_COUNT) ?? []
  const activeGenreName = genreData?.data.find((item) => item.id === genre)?.name ?? null

  return (
    <section
      id="browse"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8 md:py-20"
    >
      <div className="flex flex-col gap-2 pb-8">
        <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">The catalog</p>
        <h2 className="font-serif text-4xl font-bold sm:text-5xl">Now showing</h2>
        <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
          Live lists pulled from{' '}
          <code className="font-mono text-sm text-foreground/80">/api/movies</code> — switch
          collections or pick a genre.
        </p>
      </div>

      <div className="flex flex-col gap-4 pb-10">
        <Tabs value={collection} onValueChange={(value) => setCollection(value as Collection)}>
          <TabsList variant="line" className="w-full justify-start overflow-x-auto">
            {COLLECTION_TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="flex-none px-3">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div
          role="group"
          aria-label="Filter by genre"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          <GenreChip active={genre === null} onClick={() => setGenre(null)}>
            All genres
          </GenreChip>
          {genres.map((item) => (
            <GenreChip
              key={item.id}
              active={genre === item.id}
              onClick={() => setGenre(genre === item.id ? null : item.id)}
            >
              {item.name}
            </GenreChip>
          ))}
        </div>
      </div>

      {error ? (
        <Empty className="border border-dashed border-border py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClapperboardIcon />
            </EmptyMedia>
            <EmptyTitle>Couldn&apos;t load the catalog</EmptyTitle>
            <EmptyDescription>{error.message}</EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" size="sm" onClick={() => mutate()}>
            <RotateCwIcon data-icon="inline-start" />
            Try again
          </Button>
        </Empty>
      ) : isLoading || !data ? (
        <MovieGridSkeleton />
      ) : data.data.length === 0 ? (
        <Empty className="border border-dashed border-border py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClapperboardIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing screening in this selection</EmptyTitle>
            <EmptyDescription>Try another genre or collection.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <MovieGrid movies={data.data} />
          <p className="pt-8 font-mono text-xs text-muted-foreground">
            Showing {data.data.length} of {data.meta.totalResults.toLocaleString()} films
            {activeGenreName ? ` in ${activeGenreName}` : ''} · GET {listKey}
          </p>
        </>
      )}
    </section>
  )
}
