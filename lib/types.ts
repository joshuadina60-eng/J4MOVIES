export const COLLECTIONS = ['trending', 'popular', 'top_rated', 'now_playing', 'upcoming'] as const

export type Collection = (typeof COLLECTIONS)[number]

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

export type Genre = {
  id: number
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
  meta: PageMeta & { collection: Collection; genre: number | null }
}

export type SearchResponse = {
  data: MovieSummary[]
  meta: PageMeta & { query: string }
}

export type MovieDetailResponse = {
  data: MovieDetail
}

export type GenresResponse = {
  data: Genre[]
}

export type ApiErrorBody = {
  error: {
    code: string
    message: string
  }
}
