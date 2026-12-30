import type {
  CastMember,
  Collection,
  Country,
  Genre,
  MovieDetail,
  MovieListResponse,
  MovieSearchResponse,
  MovieSummary,
  TvCollection,
  TvDetail,
  TvEpisode,
  TvListResponse,
  TvSearchResponse,
  TvSummary,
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

type TmdbTvDetail = {
  id: number
  name?: string
  overview?: string
  poster_path?: string | null
  backdrop_path?: string | null
  first_air_date?: string
  episode_run_time?: number[]
  number_of_seasons?: number
  number_of_episodes?: number
  credits?: { cast?: { id: number; name: string; character?: string | null; profile_path?: string | null }[]; crew?: { id: number; name: string; job?: string }[] }
  vote_average?: number
  vote_count?: number
  genres?: Genre[]
  seasons?: {
    id: number
    name?: string
    season_number: number
    episode_count: number
    poster_path?: string | null
  }[]
}

type TmdbTvListItem = {
  id: number
  name?: string
  original_name?: string
  overview?: string
  first_air_date?: string
  poster_path?: string | null
  backdrop_path?: string | null
  vote_average?: number
  vote_count?: number
  popularity?: number
  genre_ids?: number[]
}

type TmdbTvListResponse = {
  page: number
  total_pages: number
  total_results: number
  results: TmdbTvListItem[]
}

type TmdbSeasonDetail = {
  episodes?: {
    id: number
    name?: string
    episode_number: number
    overview?: string
    still_path?: string | null
    runtime?: number | null
    air_date?: string | null
  }[]
}

function readCredentials() {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim()
  const apiKey = process.env.TMDB_API_KEY?.trim()
  if (!token && !apiKey) {
    throw new TmdbError(503, 'MISSING_CREDENTIALS', 'The catalogue is not configured on this server yet.')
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

function toTvSummary(show: TmdbTvListItem): TvSummary {
  return {
    id: show.id,
    name: show.name ?? 'Untitled series',
    originalName: show.original_name ?? show.name ?? 'Untitled series',
    year: toYear(show.first_air_date),
    overview: show.overview ?? '',
    posterUrl: imageUrl(show.poster_path, 'w500'),
    backdropUrl: imageUrl(show.backdrop_path, 'w1280'),
    rating: roundRating(show.vote_average),
    voteCount: show.vote_count ?? 0,
    genreIds: show.genre_ids ?? [],
    popularity: Math.round((show.popularity ?? 0) * 10) / 10,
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
  country,
  page,
}: {
  collection: Collection
  genre?: number
  country?: string
  page: number
}): Promise<MovieListResponse> {
  const response = genre || country
    ? await tmdbGet<TmdbListResponse>('/discover/movie', {
        with_genres: genre,
        with_origin_country: country,
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
      })
    : await tmdbGet<TmdbListResponse>(
        collection === 'trending' ? '/trending/movie/week' : `/movie/${collection}`,
        { include_adult: false, page },
      )

  return {
    data: response.results.map(toMovieSummary),
    meta: { ...toPageMeta(response), collection, genre: genre ?? null, country: country ?? null },
  }
}

export async function searchMovies({
  query,
  page,
}: {
  query: string
  page: number
}): Promise<MovieSearchResponse> {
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

export async function listTvShows({
  collection,
  genre,
  country,
  page,
}: {
  collection: TvCollection
  genre?: number
  country?: string
  page: number
}): Promise<TvListResponse> {
  const response = genre || country
    ? await tmdbGet<TmdbTvListResponse>('/discover/tv', {
        with_genres: genre,
        with_origin_country: country,
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
      })
    : await tmdbGet<TmdbTvListResponse>(
        collection === 'trending' ? '/trending/tv/week' : `/tv/${collection}`,
        { include_adult: false, page },
      )

  return {
    data: response.results.map(toTvSummary),
    meta: { ...toPageMeta(response), collection, genre: genre ?? null, country: country ?? null },
  }
}

export async function searchTvShows({ query, page }: { query: string; page: number }): Promise<TvSearchResponse> {
  const response = await tmdbGet<TmdbTvListResponse>('/search/tv', {
    query,
    include_adult: false,
    page,
  })
  return {
    data: response.results.map(toTvSummary),
    meta: { ...toPageMeta(response), query },
  }
}

export async function getGenres(): Promise<Genre[]> {
  const response = await tmdbGet<{ genres: Genre[] }>('/genre/movie/list', {}, 86_400)
  return response.genres
}

export async function getTvGenres(): Promise<Genre[]> {
  const response = await tmdbGet<{ genres: Genre[] }>('/genre/tv/list', {}, 86_400)
  return response.genres
}

export async function getCountries(): Promise<Country[]> {
  const response = await tmdbGet<{ iso_3166_1: string; english_name: string }[]>(
    '/configuration/countries',
    {},
    86_400,
  )
  return response
    .filter(country => /^[A-Z]{2}$/.test(country.iso_3166_1) && country.english_name.trim())
    .map(country => ({ code: country.iso_3166_1, name: country.english_name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}


export type MovieExtras = {
  trailerUrl: string | null
  watchLink: string | null
  watchProviders: string[]
}

type TmdbVideosResponse = { results?: { key: string; site: string; type: string; official?: boolean; name?: string }[] }
type TmdbWatchResponse = { results?: Record<string, { link?: string; flatrate?: { provider_name: string }[]; rent?: { provider_name: string }[]; buy?: { provider_name: string }[] }> }

/** Official trailer and legal availability links from TMDB's documented endpoints. */
export async function getMovieExtras(id: number, country = 'NG'): Promise<MovieExtras> {
  // Each extra is independent: a providers outage must not hide the trailer.
  const [videosResult, providersResult] = await Promise.allSettled([
    tmdbGet<TmdbVideosResponse>(`/movie/${id}/videos`),
    tmdbGet<TmdbWatchResponse>(`/movie/${id}/watch/providers`),
  ])
  const videos = videosResult.status === 'fulfilled' ? videosResult.value : { results: [] }
  const providers = providersResult.status === 'fulfilled' ? providersResult.value : { results: {} }
  const trailer = (videos.results || []).find(item => item.site === 'YouTube' && item.type === 'Trailer' && item.official === true)
  const region = providers.results?.[country.toUpperCase()]
  const names = [...(region?.flatrate || []), ...(region?.rent || []), ...(region?.buy || [])]
    .map(item => item.provider_name).filter((value, index, all) => all.indexOf(value) === index)
  return {
    trailerUrl: trailer ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}` : null,
    watchLink: region?.link || null,
    watchProviders: names,
  }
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

export async function getTvDetail(id: number): Promise<TvDetail> {
  const response = await tmdbGet<TmdbTvDetail>(`/tv/${id}`, { append_to_response: 'credits' })
  return {
    id: response.id,
    name: response.name || 'Untitled series',
    overview: response.overview || '',
    posterUrl: imageUrl(response.poster_path, 'w500'),
    backdropUrl: imageUrl(response.backdrop_path, 'w1280'),
    year: toYear(response.first_air_date),
    firstAirDate: response.first_air_date || null,
    episodeRuntime: response.episode_run_time?.[0] ?? null,
    numberOfSeasons: response.number_of_seasons ?? 0,
    numberOfEpisodes: response.number_of_episodes ?? 0,
    cast: (response.credits?.cast ?? []).slice(0, 10).map(member => ({ id: member.id, name: member.name, character: member.character || null, profileUrl: imageUrl(member.profile_path, 'w185') })),
    rating: roundRating(response.vote_average),
    voteCount: response.vote_count || 0,
    genres: response.genres || [],
    seasons: (response.seasons || [])
      .filter(season => season.season_number > 0)
      .map(season => ({
        id: season.id,
        name: season.name || `Season ${season.season_number}`,
        seasonNumber: season.season_number,
        episodeCount: season.episode_count,
        posterUrl: imageUrl(season.poster_path, 'w500'),
      })),
  }
}

export async function getTvSeason(id: number, seasonNumber: number): Promise<TvEpisode[]> {
  const response = await tmdbGet<TmdbSeasonDetail>(`/tv/${id}/season/${seasonNumber}`)
  return (response.episodes || []).map(episode => ({
    id: episode.id,
    name: episode.name || `Episode ${episode.episode_number}`,
    episodeNumber: episode.episode_number,
    overview: episode.overview || '',
    stillUrl: imageUrl(episode.still_path, 'w500'),
    runtime: episode.runtime ?? null,
    airDate: episode.air_date || null,
  }))
}

export async function browseCatalogue({ type, page, year }: { type: 'movie' | 'tv' | 'anime' | 'anime-movies'; page: number; year?: number }) {
  const anime = type === 'anime' || type === 'anime-movies' ? { with_genres: 16, with_origin_country: 'JP' } : {}
  const base = { ...anime, include_adult: false, sort_by: 'popularity.desc', page }
  if (type === 'movie' || type === 'anime-movies') {
    const response = await tmdbGet<TmdbListResponse>('/discover/movie', { ...base, primary_release_year: year })
    return { data: response.results.map(toMovieSummary), meta: toPageMeta(response) }
  }
  const response = await tmdbGet<TmdbTvListResponse>('/discover/tv', { ...base, first_air_date_year: year })
  return { data: response.results.map(toTvSummary), meta: toPageMeta(response) }
}
