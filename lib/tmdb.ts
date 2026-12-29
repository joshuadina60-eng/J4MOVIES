import type {
  CastMember,
  Collection,
  Genre,
  MovieDetail,
  MovieListResponse,
  MovieSummary,
  SearchResponse,
} from './types'

const TMDB_BASE_URL = 'https://api.themoviedb.org/3'
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p'
const DEFAULT_REVALIDATE_SECONDS = 300

export class TmdbError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'TmdbError'
    this.status = status
    this.code = code
  }
}

type TmdbListItem = {
  id: number
  title?: string
  original_title?: string
  overview?: string
  release_date?: string
  poster_path?: string | null
  backdrop_path?: string | null
  vote_average?: number
  vote_count?: number
  popularity?: number
  genre_ids?: number[]
}

type TmdbListResponse = {
  page: number
  total_pages: number
  total_results: number
  results: TmdbListItem[]
}

type TmdbMovieDetail = TmdbListItem & {
  tagline?: string | null
  runtime?: number | null
  status?: string
  genres?: Genre[]
  credits?: {
    cast?: { id: number; name: string; character?: string | null; profile_path?: string | null }[]
    crew?: { id: number; name: string; job?: string }[]
  }
  similar?: { results?: TmdbListItem[] }
}

function readCredentials() {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim()
  const apiKey = process.env.TMDB_API_KEY?.trim()
  if (!token && !apiKey) {
    throw new TmdbError(500, 'MISSING_CREDENTIALS', 'TMDB credentials are not configured on the server.')
  }
  return { token, apiKey }
}

async function tmdbGet<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  revalidate = DEFAULT_REVALIDATE_SECONDS,
): Promise<T> {
  const { token, apiKey } = readCredentials()
  const url = new URL(`${TMDB_BASE_URL}${path}`)
  url.searchParams.set('language', 'en-US')
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }
  if (!token && apiKey) {
    url.searchParams.set('api_key', apiKey)
  }

  let response: Response
  try {
    response = await fetch(url, {
      headers: token
        ? { Authorization: `Bearer ${token}`, Accept: 'application/json' }
        : { Accept: 'application/json' },
      next: { revalidate },
    })
  } catch (error) {
    console.log('[v0] TMDB network error', path, error instanceof Error ? error.message : error)
    throw new TmdbError(502, 'UPSTREAM_UNREACHABLE', 'The movie database could not be reached. Try again shortly.')
  }

  if (!response.ok) {
    console.log('[v0] TMDB request failed', path, response.status)
    if (response.status === 404) {
      throw new TmdbError(404, 'NOT_FOUND', 'That film is not in the catalog.')
    }
    throw new TmdbError(502, 'UPSTREAM_ERROR', 'The movie database returned an unexpected response.')
  }

  return (await response.json()) as T
}

function imageUrl(path: string | null | undefined, size: string): string | null {
  return path ? `${IMAGE_BASE_URL}/${size}${path}` : null
}

function toYear(releaseDate: string | undefined): string | null {
  if (!releaseDate || !/^\d{4}/.test(releaseDate)) return null
  return releaseDate.slice(0, 4)
}

function roundRating(value: number | undefined): number {
  return Math.round((value ?? 0) * 10) / 10
}

function toMovieSummary(movie: TmdbListItem): MovieSummary {
  return {
    id: movie.id,
    title: movie.title ?? 'Untitled',
    originalTitle: movie.original_title ?? movie.title ?? 'Untitled',
    year: toYear(movie.release_date),
    releaseDate: movie.release_date || null,
    overview: movie.overview ?? '',
    posterUrl: imageUrl(movie.poster_path, 'w500'),
    backdropUrl: imageUrl(movie.backdrop_path, 'w1280'),
    rating: roundRating(movie.vote_average),
    voteCount: movie.vote_count ?? 0,
    genreIds: movie.genre_ids ?? [],
    popularity: Math.round((movie.popularity ?? 0) * 10) / 10,
  }
}

function toPageMeta(response: { page: number; total_pages: number; total_results: number }) {
  return {
    page: response.page,
    totalPages: Math.min(response.total_pages, 500),
    totalResults: response.total_results,
  }
}

export async function listMovies({
  collection,
  genre,
  page,
}: {
  collection: Collection
  genre?: number
  page: number
}): Promise<MovieListResponse> {
  const response = genre
    ? await tmdbGet<TmdbListResponse>('/discover/movie', {
        with_genres: genre,
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
        'vote_count.gte': 50,
      })
    : await tmdbGet<TmdbListResponse>(
        collection === 'trending' ? '/trending/movie/week' : `/movie/${collection}`,
        { include_adult: false, page },
      )

  return {
    data: response.results.map(toMovieSummary),
    meta: { ...toPageMeta(response), collection, genre: genre ?? null },
  }
}

export async function searchMovies({
  query,
  page,
}: {
  query: string
  page: number
}): Promise<SearchResponse> {
  const response = await tmdbGet<TmdbListResponse>('/search/movie', {
    query,
    include_adult: false,
    page,
  })

  return {
    data: response.results.map(toMovieSummary),
    meta: { ...toPageMeta(response), query },
  }
}

export async function getGenres(): Promise<Genre[]> {
  const response = await tmdbGet<{ genres: Genre[] }>('/genre/movie/list', {}, 86_400)
  return response.genres
}

export async function getMovieDetail(id: number): Promise<MovieDetail> {
  const response = await tmdbGet<TmdbMovieDetail>(`/movie/${id}`, {
    append_to_response: 'credits,similar',
  })

  const director = response.credits?.crew?.find((member) => member.job === 'Director')?.name ?? null
  const cast: CastMember[] = (response.credits?.cast ?? []).slice(0, 10).map((member) => ({
    id: member.id,
    name: member.name,
    character: member.character || null,
    profileUrl: imageUrl(member.profile_path, 'w185'),
  }))
  const similar = (response.similar?.results ?? [])
    .filter((movie) => movie.id !== response.id && movie.poster_path)
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 10)
    .map(toMovieSummary)

  return {
    ...toMovieSummary(response),
    genreIds: response.genres?.map((genre) => genre.id) ?? [],
    tagline: response.tagline || null,
    runtime: response.runtime ?? null,
    status: response.status ?? 'Released',
    genres: response.genres ?? [],
    director,
    cast,
    similar,
  }
}
