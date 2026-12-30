import type { Metadata } from 'next'
import Link from 'next/link'
import { MovieGrid } from '@/components/movie-grid'
import { browseCatalogue } from '@/lib/tmdb'

export const metadata: Metadata = { title: 'All titles' }
export const dynamic = 'force-dynamic'

const TYPES = [['movie', 'Movies'], ['tv', 'Series'], ['anime', 'Anime series'], ['anime-movies', 'Anime films']] as const

export default async function BrowsePage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string; year?: string }> }) {
  const query = await searchParams
  const type = TYPES.find(([value]) => value === query.type)?.[0] ?? 'movie'
  const page = Math.min(500, Math.max(1, Math.trunc(Number(query.page)) || 1))
  const requested = Math.trunc(Number(query.year))
  const year = requested >= 1888 && requested <= 2100 ? requested : undefined
  const result = await browseCatalogue({ type, page, year }).catch(() => null)
  const href = (next: number) => `/browse?type=${type}&page=${next}${year ? `&year=${year}` : ''}`
  const pill = 'rounded-full border border-white/25 px-5 py-2 text-sm'

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <h1 className="text-3xl font-black">All titles</h1>
      <nav className="flex flex-wrap gap-2">
        {TYPES.map(([value, label]) => <Link key={value} href={`/browse?type=${value}`} className={`${pill} ${value === type ? 'bg-white text-black' : ''}`}>{label}</Link>)}
      </nav>
      <form action="/browse" className="flex gap-2">
        <input type="hidden" name="type" value={type} />
        <input name="year" inputMode="numeric" defaultValue={year} placeholder="Year" aria-label="Release year" className="w-28 rounded-full border border-white/25 bg-transparent px-4 py-2 text-sm" />
        <button className={pill}>Filter</button>
      </form>
      {!result ? <p>Titles are temporarily unavailable. <a className="underline" href={href(page)}>Retry</a></p>
        : result.data.length ? <MovieGrid movies={result.data} />
        : <p>No titles on this page.</p>}
      {result && <div className="flex items-center justify-between gap-3">
        {page > 1 ? <Link className={pill} href={href(page - 1)}>Previous</Link> : <span />}
        <span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, result.meta.totalPages)}</span>
        {page < result.meta.totalPages ? <Link className={pill} href={href(page + 1)}>Next</Link> : <span />}
      </div>}
    </div>
  )
}
