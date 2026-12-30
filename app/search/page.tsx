import type { Metadata } from 'next'
import { SearchClient } from '@/components/search-client'

export const metadata: Metadata = {
  title: 'Search',
  description: 'Search movies, series and anime by title.',
}

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[]; type?: string }>
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q, type } = await searchParams
  const initialQuery = typeof q === 'string' ? q.slice(0, 100) : ''
  const initialType = type === 'tv' || type === 'movie' ? type : 'all'

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 md:py-20">
      <SearchClient initialQuery={initialQuery} initialType={initialType} />
    </div>
  )
}
