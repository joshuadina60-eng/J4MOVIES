import { readCatalog, type CatalogSource } from '@/lib/catalog'
import { isCustomMovieId, isValidCatalogKey } from '@/lib/media-rules'
import type { MovieDetail, MovieSummary } from '@/lib/types'

/**
 * Catalogue view of administrator-uploaded titles that are not in TMDB.
 * They are registered as movies under a reserved id range and appear in the
 * normal J4 MOVIES catalogue (home rail, search, detail page) once saved.
 */

export type LibraryMovie = {
  id: number
  key: string
  title: string
  year: number
  description: string
  posterUrl: string | null
  addedAt: string | null
}

function toLibraryMovie(key: string, source: CatalogSource): LibraryMovie | null {
  const id = Number(key)
  if (!isValidCatalogKey(key) || !isCustomMovieId(id)) return null
  if (source.meta?.custom !== true) return null
  return {
    id,
    key,
    title: source.title,
    year: source.year,
    description: source.meta.description ?? '',
    // Posters are served through our own origin so storage hosts stay private.
    posterUrl: source.meta.poster ? `/api/poster/${id}` : null,
    addedAt: source.meta.addedAt ?? null,
  }
}

export async function listLibraryMovies(): Promise<LibraryMovie[]> {
  try {
    const catalog = await readCatalog()
    return Object.entries(catalog)
      .map(([key, source]) => toLibraryMovie(key, source))
      .filter((movie): movie is LibraryMovie => Boolean(movie))
      .sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? '') || a.title.localeCompare(b.title))
  } catch (error) {
    console.error('[J4] Library catalogue could not be read:', error instanceof Error ? error.message : error)
    return []
  }
}

export async function getLibraryMovie(id: number): Promise<LibraryMovie | null> {
  if (!isCustomMovieId(id)) return null
  try {
    const catalog = await readCatalog()
    const source = catalog[String(id)]
    return source ? toLibraryMovie(String(id), source) : null
  } catch (error) {
    console.error('[J4] Library title could not be read:', error instanceof Error ? error.message : error)
    return null
  }
}

export function libraryMovieToSummary(movie: LibraryMovie): MovieSummary {
  return {
    id: movie.id,
    title: movie.title,
    originalTitle: movie.title,
    year: String(movie.year),
    releaseDate: null,
    overview: movie.description,
    posterUrl: movie.posterUrl,
    backdropUrl: null,
    rating: 0,
    voteCount: 0,
    genreIds: [],
    popularity: 0,
  }
}

export function libraryMovieToDetail(movie: LibraryMovie): MovieDetail {
  return {
    ...libraryMovieToSummary(movie),
    tagline: null,
    runtime: null,
    status: 'Released',
    genres: [],
    director: null,
    cast: [],
    similar: [],
  }
}
