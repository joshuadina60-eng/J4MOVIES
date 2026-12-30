export const COLLECTIONS = ['trending', 'popular', 'top_rated', 'now_playing', 'upcoming'] as const

export type Collection = (typeof COLLECTIONS)[number]

export const TV_COLLECTIONS = ['trending', 'popular', 'top_rated', 'airing_today', 'on_the_air'] as const

export type TvCollection = (typeof TV_COLLECTIONS)[number]

export type MovieSummary = {
  id: number
  title: string
  originalTitle: string
  year: string | null
  releaseDate: string | null
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  rating: number
  voteCount: number
  genreIds: number[]
  popularity: number
}

export type TvSummary = {
  id: number
  name: string
  originalName: string
  year: string | null
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  rating: number
  voteCount: number
  genreIds: number[]
  popularity: number
}

export type Genre = {
  id: number
  name: string
}

export type Country = {
  code: string
  name: string
}

export type CastMember = {
  id: number
  name: string
  character: string | null
  profileUrl: string | null
}

export type MovieDetail = MovieSummary & {
  tagline: string | null
  runtime: number | null
  status: string
  genres: Genre[]
  director: string | null
  cast: CastMember[]
  similar: MovieSummary[]
}

export type PageMeta = {
  page: number
  totalPages: number
  totalResults: number
}

export type MovieListResponse = {
  data: MovieSummary[]
  meta: PageMeta & { collection: Collection; genre: number | null; country: string | null }
}

export type MovieSearchResponse = {
  data: MovieSummary[]
  meta: PageMeta & { query: string }
}

export type TvSearchResponse = {
  data: TvSummary[]
  meta: PageMeta & { query: string }
}

export type SearchItem = (MovieSummary | TvSummary) & { mediaType: 'movie' | 'tv' }

export type SearchResponse = {
  data: SearchItem[]
  meta: PageMeta & { query: string; closest?: boolean }
}

export type TvListResponse = {
  data: TvSummary[]
  meta: PageMeta & { collection: TvCollection; genre: number | null; country: string | null; query?: string }
}

export type MovieDetailResponse = {
  data: MovieDetail
}

export type TvSeason = {
  id: number
  name: string
  seasonNumber: number
  episodeCount: number
  posterUrl: string | null
}

export type TvEpisode = {
  id: number
  name: string
  episodeNumber: number
  overview: string
  stillUrl: string | null
  runtime: number | null
  airDate: string | null
}

export type TvDetail = {
  id: number
  name: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  year: string | null
  firstAirDate: string | null
  episodeRuntime: number | null
  numberOfSeasons: number
  numberOfEpisodes: number
  cast: CastMember[]
  rating: number
  voteCount: number
  genres: Genre[]
  seasons: TvSeason[]
}

export type GenresResponse = {
  data: Genre[]
}

export type TvGenresResponse = {
  data: Genre[]
}

export type CountriesResponse = {
  data: Country[]
}

export type ApiErrorBody = {
  error: {
    code: string
    message: string
  }
}
