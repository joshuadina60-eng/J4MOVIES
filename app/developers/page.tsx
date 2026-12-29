import type { Metadata } from 'next'
import { ApiConsole } from '@/components/api-console'
import { CodeBlock } from '@/components/code-block'
import { Badge } from '@/components/ui/badge'

export const metadata: Metadata = {
  title: 'API',
  description:
    'J4 MOVIES exposes a small keyless REST API over its film catalog: lists, search, genres and film details.',
}

const BASE_URL_PLACEHOLDER = 'https://your-marquee.vercel.app'

type ParamRow = {
  name: string
  type: string
  default: string
  notes: string
}

type EndpointDoc = {
  path: string
  summary: string
  params: ParamRow[]
  request: string
  response: string
}

const ENDPOINTS: EndpointDoc[] = [
  {
    path: '/api/movies',
    summary:
      'A page of films from one of five collections. Pass a genre id instead to discover within that genre, sorted by popularity.',
    params: [
      {
        name: 'collection',
        type: 'string',
        default: 'trending',
        notes: 'One of trending, popular, top_rated, now_playing, upcoming. Ignored when genre is set.',
      },
      {
        name: 'genre',
        type: 'integer',
        default: '—',
        notes: 'TMDB genre id (find them via /api/genres). Switches the query to a popularity-sorted discover search.',
      },
      { name: 'page', type: 'integer', default: '1', notes: '1 to 500.' },
    ],
    request: `curl "${BASE_URL_PLACEHOLDER}/api/movies?collection=popular&page=1"`,
    response: `{
  "data": [
    {
      "id": 278,
      "title": "The Shawshank Redemption",
      "originalTitle": "The Shawshank Redemption",
      "year": "1994",
      "releaseDate": "1994-09-23",
      "overview": "Imprisoned in the 1940s for the double murder...",
      "posterUrl": "https://image.tmdb.org/t/p/w500/...",
      "backdropUrl": "https://image.tmdb.org/t/p/w1280/...",
      "rating": 8.7,
      "voteCount": 27312,
      "genreIds": [18, 80],
      "popularity": 92.4
    }
  ],
  "meta": {
    "page": 1,
    "totalPages": 500,
    "totalResults": 10000,
    "collection": "popular",
    "genre": null
  }
}`,
  },
  {
    path: '/api/movies/{id}',
    summary:
      'One film by its TMDB id, expanded with director, cast and up to ten similar titles.',
    params: [
      {
        name: 'id',
        type: 'integer · path',
        default: '—',
        notes: 'TMDB film id, for example 603 for The Matrix.',
      },
    ],
    request: `curl "${BASE_URL_PLACEHOLDER}/api/movies/603"`,
    response: `{
  "data": {
    "id": 603,
    "title": "The Matrix",
    "year": "1999",
    "rating": 8.2,
    "posterUrl": "https://image.tmdb.org/t/p/w500/...",
    "backdropUrl": "https://image.tmdb.org/t/p/w1280/...",
    "overview": "Set in the 22nd century, The Matrix tells...",
    "genreIds": [28, 878, 53],
    "tagline": "Welcome to the Real World.",
    "runtime": 136,
    "status": "Released",
    "genres": [
      { "id": 28, "name": "Action" },
      { "id": 878, "name": "Science Fiction" }
    ],
    "director": "Lana Wachowski",
    "cast": [
      {
        "id": 6384,
        "name": "Keanu Reeves",
        "character": "Neo",
        "profileUrl": "https://image.tmdb.org/t/p/w185/..."
      }
    ],
    "similar": [
      { "id": 604, "title": "The Matrix Reloaded", "year": "2003", "rating": 7.0 }
    ]
  }
}`,
  },
  {
    path: '/api/search',
    summary: 'Search the catalog by film title.',
    params: [
      { name: 'q', type: 'string', default: 'required', notes: 'Film title to search, 1 to 100 characters.' },
      { name: 'page', type: 'integer', default: '1', notes: '1 to 500.' },
    ],
    request: `curl "${BASE_URL_PLACEHOLDER}/api/search?q=dune"`,
    response: `{
  "data": [
    {
      "id": 438631,
      "title": "Dune",
      "originalTitle": "Dune",
      "year": "2021",
      "releaseDate": "2021-09-15",
      "overview": "Paul Atreides, a brilliant and gifted young man...",
      "posterUrl": "https://image.tmdb.org/t/p/w500/...",
      "backdropUrl": "https://image.tmdb.org/t/p/w1280/...",
      "rating": 7.8,
      "voteCount": 12455,
      "genreIds": [878, 12],
      "popularity": 88.1
    }
  ],
  "meta": {
    "page": 1,
    "totalPages": 3,
    "totalResults": 58,
    "query": "dune"
  }
}`,
  },
  {
    path: '/api/genres',
    summary: 'The genre list used for filtering and for the genre parameter on /api/movies.',
    params: [],
    request: `curl "${BASE_URL_PLACEHOLDER}/api/genres"`,
    response: `{
  "data": [
    { "id": 28, "name": "Action" },
    { "id": 12, "name": "Adventure" },
    { "id": 16, "name": "Animation" }
  ]
}`,
  },
]

const FILM_FIELDS: { name: string; type: string; notes: string }[] = [
  { name: 'id', type: 'number', notes: 'TMDB film id.' },
  { name: 'title', type: 'string', notes: 'Display title.' },
  { name: 'originalTitle', type: 'string', notes: 'Title in the original language.' },
  { name: 'year', type: 'string | null', notes: 'Release year, or null when unannounced.' },
  { name: 'releaseDate', type: 'string | null', notes: 'ISO date (YYYY-MM-DD).' },
  { name: 'overview', type: 'string', notes: 'Short synopsis.' },
  { name: 'posterUrl', type: 'string | null', notes: 'Full poster image URL (w500).' },
  { name: 'backdropUrl', type: 'string | null', notes: 'Full backdrop image URL (w1280).' },
  { name: 'rating', type: 'number', notes: 'Average score out of 10, one decimal.' },
  { name: 'voteCount', type: 'number', notes: 'How many ratings the score is based on.' },
  { name: 'genreIds', type: 'number[]', notes: 'Genre ids matching /api/genres.' },
  { name: 'popularity', type: 'number', notes: 'Relative popularity score.' },
]

const DETAIL_FIELDS: { name: string; type: string; notes: string }[] = [
  { name: 'tagline', type: 'string | null', notes: "The film's tagline, when it has one." },
  { name: 'runtime', type: 'number | null', notes: 'Length in minutes.' },
  { name: 'status', type: 'string', notes: 'Release status, e.g. Released.' },
  { name: 'genres', type: '{ id, name }[]', notes: 'Named genres.' },
  { name: 'director', type: 'string | null', notes: 'Director credit from the crew.' },
  { name: 'cast', type: '{ id, name, character, profileUrl }[]', notes: 'Top ten billed cast.' },
  { name: 'similar', type: 'Film[]', notes: 'Up to ten related films in list-item shape.' },
]

const ERRORS: { status: string; codes: string; notes: string }[] = [
  { status: '400', codes: 'INVALID_QUERY, INVALID_ID, MISSING_QUERY', notes: 'A parameter is missing or malformed.' },
  { status: '404', codes: 'NOT_FOUND', notes: 'The film id does not exist in the catalog.' },
  { status: '500', codes: 'MISSING_CREDENTIALS, INTERNAL_ERROR', notes: 'Server misconfiguration or unexpected failure.' },
  { status: '502', codes: 'UPSTREAM_ERROR, UPSTREAM_UNREACHABLE', notes: 'The upstream movie database failed or timed out.' },
]

const ERROR_EXAMPLE = `{
  "error": {
    "code": "INVALID_QUERY",
    "message": "page: Too big: expected number to be <=500"
  }
}`

const FACTS: { label: string; value: string }[] = [
  { label: 'Base path', value: '/api' },
  { label: 'Auth', value: 'None' },
  { label: 'Format', value: 'JSON' },
  { label: 'CORS', value: 'Open (GET)' },
]

function ParamTable({ rows }: { rows: ParamRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border/70">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr className="border-b border-border/70 text-xs tracking-wider text-muted-foreground uppercase">
            <th className="px-4 py-2.5 font-medium">Parameter</th>
            <th className="px-4 py-2.5 font-medium">Type</th>
            <th className="px-4 py-2.5 font-medium">Default</th>
            <th className="px-4 py-2.5 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {rows.map((row) => (
            <tr key={row.name} className="align-top">
              <td className="px-4 py-2.5 font-mono text-[13px] whitespace-nowrap text-primary">
                {row.name}
              </td>
              <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
                {row.type}
              </td>
              <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap text-foreground/80">
                {row.default}
              </td>
              <td className="px-4 py-2.5 leading-relaxed text-muted-foreground">{row.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FieldList({ rows }: { rows: { name: string; type: string; notes: string }[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.name} className="flex flex-col gap-0.5">
          <dt className="flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-[13px] text-foreground">{row.name}</span>
            <span className="font-mono text-xs text-primary/80">{row.type}</span>
          </dt>
          <dd className="text-sm leading-relaxed text-muted-foreground">{row.notes}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function DevelopersPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-5 py-14 sm:px-8 md:py-20">
      <header className="flex flex-col gap-5">
        <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">
          Public API · v1
        </p>
        <h1 className="max-w-3xl font-serif text-4xl leading-[1.05] font-bold text-balance sm:text-5xl md:text-6xl">
          Your catalog, as an API.
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
          J4 MOVIES is a film catalog that is also a small REST API. This site&apos;s own pages read
          from these endpoints, and so can your apps, scripts or bots. Requests are keyless,
          responses are JSON, and the upstream TMDB credential never leaves the server.
        </p>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 sm:grid-cols-4">
          {FACTS.map((fact) => (
            <div key={fact.label} className="flex flex-col gap-1 bg-background px-4 py-3">
              <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              <dd className="font-mono text-sm text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">
            Try it live
          </p>
          <h2 className="font-serif text-3xl font-bold sm:text-4xl">Send a real request</h2>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
            Requests below hit this site&apos;s live API from your browser, using the same
            endpoints documented further down.
          </p>
        </div>
        <ApiConsole />
      </section>

      <section className="flex flex-col gap-12">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">
            Endpoints
          </p>
          <h2 className="font-serif text-3xl font-bold sm:text-4xl">Reference</h2>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
            Every response is shaped as{' '}
            <code className="font-mono text-sm text-foreground/85">{'{ data, meta? }'}</code> on
            success and{' '}
            <code className="font-mono text-sm text-foreground/85">{'{ error }'}</code> on
            failure. Responses carry{' '}
            <code className="font-mono text-sm text-foreground/85">Cache-Control</code> so they
            can be cached at the edge for five minutes.
          </p>
        </div>

        {ENDPOINTS.map((endpoint) => (
          <article
            key={endpoint.path}
            className="flex flex-col gap-5 border-t border-border/70 pt-10"
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline" className="border-primary/40 font-mono text-primary">
                  GET
                </Badge>
                <h3 className="font-mono text-lg text-foreground sm:text-xl">{endpoint.path}</h3>
              </div>
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
                {endpoint.summary}
              </p>
            </div>

            {endpoint.params.length > 0 && <ParamTable rows={endpoint.params} />}

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <h4 className="text-xs tracking-[0.15em] text-muted-foreground uppercase">
                  Request
                </h4>
                <CodeBlock>{endpoint.request}</CodeBlock>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <h4 className="text-xs tracking-[0.15em] text-muted-foreground uppercase">
                  200 response
                </h4>
                <CodeBlock>{endpoint.response}</CodeBlock>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="flex flex-col gap-8 border-t border-border/70 pt-10">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">Shapes</p>
          <h2 className="font-serif text-3xl font-bold sm:text-4xl">The film object</h2>
        </div>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-medium text-foreground">
              Film — used in lists and search results
            </h3>
            <FieldList rows={FILM_FIELDS} />
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-medium text-foreground">
              Film detail — adds these fields
            </h3>
            <FieldList rows={DETAIL_FIELDS} />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-6 border-t border-border/70 pt-10">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">Errors</p>
          <h2 className="font-serif text-3xl font-bold sm:text-4xl">When something goes wrong</h2>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-border/70 text-xs tracking-wider text-muted-foreground uppercase">
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Codes</th>
                  <th className="px-4 py-2.5 font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {ERRORS.map((row) => (
                  <tr key={row.status} className="align-top">
                    <td className="px-4 py-2.5 font-mono text-[13px] text-destructive">
                      {row.status}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs leading-relaxed text-foreground/85">
                      {row.codes}
                    </td>
                    <td className="px-4 py-2.5 leading-relaxed text-muted-foreground">
                      {row.notes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className="text-xs tracking-[0.15em] text-muted-foreground uppercase">
              Error shape
            </h3>
            <CodeBlock>{ERROR_EXAMPLE}</CodeBlock>
          </div>
        </div>
      </section>

      <p className="max-w-3xl border-t border-border/70 pt-8 text-sm leading-relaxed text-muted-foreground">
        Film metadata and artwork come from TMDB and are cached server-side for a few minutes.
        This product uses the TMDB API but is not endorsed or certified by TMDB. Please keep
        request volume reasonable — this API is meant for personal and small project use.
      </p>
    </div>
  )
}
