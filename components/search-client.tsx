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
import type { SearchResponse } from '@/lib/types'

const SUGGESTIONS = ['Dune', 'Parasite', 'Spirited Away', 'The Godfather']

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

async function fetcher(url: string): Promise<SearchResponse> {
  const response = await fetch(url)
  const body = await response.json()
  if (!response.ok) {
    throw new Error(body?.error?.message ?? 'Search failed')
  }
  return body as SearchResponse
}

export function SearchClient({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery)
  const term = useDebouncedValue(query.trim(), 350)
  const searchKey = term ? `/api/search?q=${encodeURIComponent(term)}&page=1` : null

  const { data, error, isLoading, isValidating, mutate } = useSWR<SearchResponse>(
    searchKey,
    fetcher,
    { keepPreviousData: true },
  )

  useEffect(() => {
    const nextUrl = term ? `/search?q=${encodeURIComponent(term)}` : '/search'
    window.history.replaceState(null, '', nextUrl)
  }, [term])

  const showBusy = Boolean(searchKey) && (isLoading || isValidating)

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">Search</p>
        <h1 className="font-serif text-4xl font-bold text-balance sm:text-5xl">Find a film</h1>
        <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
          Results arrive from{' '}
          <code className="font-mono text-sm text-foreground/80">/api/search</code>, the same
          endpoint this site uses for every title lookup.
        </p>
      </header>

      <form
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="relative w-full max-w-2xl"
      >
        <label htmlFor="film-search" className="sr-only">
          Search films by title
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
          placeholder="Search by film title…"
          autoComplete="off"
          className="h-13 w-full rounded-full border-input bg-card/60 pr-4 pl-12 text-base placeholder:text-muted-foreground/80 md:text-base"
        />
      </form>

      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {!searchKey
          ? ''
          : error
            ? 'The search request failed.'
            : data && !showBusy
              ? `${data.meta.totalResults.toLocaleString()} ${
                  data.meta.totalResults === 1 ? 'film' : 'films'
                } matched “${data.meta.query}”`
              : 'Searching…'}
      </p>

      {!searchKey ? (
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-border p-6 sm:p-8">
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Type a film title to search the catalog, or jump in with one of these:
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <Button
                key={suggestion}
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full px-3.5"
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
            <EmptyTitle>No films matched “{data.meta.query}”</EmptyTitle>
            <EmptyDescription>
              Try a shorter title, or check the spelling of the film name.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <MovieGrid movies={data.data} />
          <p className="font-mono text-xs text-muted-foreground">GET {searchKey}</p>
        </>
      )}
    </div>
  )
}
