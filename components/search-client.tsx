'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { RotateCwIcon, SearchIcon } from 'lucide-react'
import { MovieGrid, MovieGridSkeleton } from '@/components/movie-grid'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import type { SearchResponse, TvListResponse } from '@/lib/types'

const SUGGESTIONS = ['The Big Bang Theory', 'Dune', 'Parasite', 'Spirited Away', 'The Godfather']

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const body = await response.json()
  if (!response.ok) {
    throw new Error(body?.error?.message ?? 'Search failed')
  }
  return body as T
}

export function SearchClient({ initialQuery, initialType = 'all' }: { initialQuery: string; initialType?: 'all' | 'movie' | 'tv' }) {
  const [query, setQuery] = useState(initialQuery)
  const [type, setType] = useState<'all' | 'movie' | 'tv'>(initialType)
  const term = useDebouncedValue(query.trim(), 350)
  const [page, setPage] = useState(1)
  useEffect(() => setPage(1), [term, type])
  const searchKey = term ? `/api/search?q=${encodeURIComponent(term)}&type=${type}&page=${page}` : null

  const movieSearch = useSWR<SearchResponse>(
    type !== 'tv' ? searchKey : null,
    fetcher,
    { keepPreviousData: true },
  )
  const tvSearch = useSWR<TvListResponse>(
    type === 'tv' ? searchKey : null,
    fetcher,
    { keepPreviousData: true },
  )
  const data = type === 'tv' ? tvSearch.data : movieSearch.data
  const error = type === 'tv' ? tvSearch.error : movieSearch.error
  const isLoading = type === 'tv' ? tvSearch.isLoading : movieSearch.isLoading
  const isValidating = type === 'tv' ? tvSearch.isValidating : movieSearch.isValidating
  const mutate = type === 'tv' ? tvSearch.mutate : movieSearch.mutate

  useEffect(() => {
    const params = new URLSearchParams()
    if (term) params.set('q', term)
    if (type !== 'all') params.set('type', type)
    const nextUrl = params.size ? `/search?${params}` : '/search'
    window.history.replaceState(null, '', nextUrl)
  }, [term, type])

  const showBusy = Boolean(searchKey) && (isLoading || isValidating)

  return (
    <div className="flex flex-col gap-10">
      <header className="panel px-6 pt-10 pb-6"><h1 className="font-serif text-3xl sm:text-4xl">Discover</h1></header>

      <div className="flex gap-2" role="group" aria-label="Search type">
        {(['all', 'movie', 'tv'] as const).map((option) => <Button key={option} type="button" variant={type === option ? 'secondary' : 'outline'} className="rounded-full px-5 capitalize" onClick={() => setType(option)}>{option === 'tv' ? 'Series & anime' : option === 'movie' ? 'Movies' : 'All Titles'}</Button>)}
      </div>

      <form
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="relative w-full max-w-2xl"
      >
        <label htmlFor="film-search" className="sr-only">
          Search titles by name
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id="film-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={type === 'tv' ? 'Search series and anime…' : type === 'movie' ? 'Search movies…' : 'Search all movies and series…'}
          autoComplete="off"
          className="h-13 w-full rounded-full border-input bg-white/5 pr-4 pl-12 text-base placeholder:text-muted-foreground/80 md:text-base"
        />
      </form>

      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {!searchKey
          ? ''
          : error
            ? 'The search request failed.'
            : data && !showBusy
              ? (data.meta as { closest?: boolean }).closest
                ? `Closest matches for “${data.meta.query}”`
                : `${data.meta.totalResults.toLocaleString()} ${
                  data.meta.totalResults === 1 ? (type === 'tv' ? 'series' : type === 'movie' ? 'movie' : 'title') : (type === 'tv' ? 'series' : type === 'movie' ? 'movies' : 'titles')
                } matched “${data.meta.query}”`
              : 'Searching…'}
      </p>

      {!searchKey ? (
        <div className="flex flex-col items-start gap-4 panel p-6">
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <Button
                key={suggestion}
                type="button"
                variant="outline"
                className="h-11 rounded-full px-5"
                onClick={() => setQuery(suggestion)}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        </div>
      ) : error ? (
        <Empty className="border border-dashed border-border py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>Couldn&apos;t run that search</EmptyTitle>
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
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>No {type === 'tv' ? 'series' : type === 'movie' ? 'movies' : 'titles'} matched “{data.meta.query}”</EmptyTitle>
            <EmptyDescription>
              Try a shorter title, or switch between All Titles, Movies and Series & anime.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <MovieGrid movies={data.data} />
          {data.meta.totalPages > 1 && <div className="flex items-center justify-between">
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-sm text-muted-foreground">Page {page} of {data.meta.totalPages}</span>
            <Button variant="outline" disabled={page >= data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>}
        </>
      )}
    </div>
  )
}
