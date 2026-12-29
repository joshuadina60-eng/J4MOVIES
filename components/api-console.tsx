'use client'

import { useState } from 'react'
import { CheckIcon, CopyIcon, PlayIcon, RotateCwIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type EndpointField = {
  name: string
  label: string
  placeholder?: string
  defaultValue?: string
  options?: string[]
}

type Endpoint = {
  id: string
  description: string
  path: string
  fields: EndpointField[]
}

const ENDPOINTS: Endpoint[] = [
  {
    id: 'list',
    description:
      'Trending, popular, top-rated, in theatres or upcoming. Add a genre id to discover within it.',
    path: '/api/movies',
    fields: [
      {
        name: 'collection',
        label: 'collection',
        defaultValue: 'trending',
        options: ['trending', 'popular', 'top_rated', 'now_playing', 'upcoming'],
      },
      { name: 'genre', label: 'genre', placeholder: 'genre id, e.g. 878' },
      { name: 'page', label: 'page', defaultValue: '1' },
    ],
  },
  {
    id: 'detail',
    description: 'One film by TMDB id, with director, cast and similar titles.',
    path: '/api/movies/{id}',
    fields: [{ name: 'id', label: 'id', defaultValue: '603' }],
  },
  {
    id: 'search',
    description: 'Search the catalog by film title.',
    path: '/api/search',
    fields: [
      { name: 'q', label: 'q', defaultValue: 'blade runner' },
      { name: 'page', label: 'page', defaultValue: '1' },
    ],
  },
  {
    id: 'genres',
    description: 'The genre list used for filtering.',
    path: '/api/genres',
    fields: [],
  },
]

type ConsoleResult = {
  ok: boolean
  status: number
  statusText: string
  durationMs: number
  path: string
  url: string
  bodyText: string
}

function initialValues(): Record<string, Record<string, string>> {
  return Object.fromEntries(
    ENDPOINTS.map((endpoint) => [
      endpoint.id,
      Object.fromEntries(endpoint.fields.map((field) => [field.name, field.defaultValue ?? ''])),
    ]),
  )
}

function buildRequestPath(endpoint: Endpoint, values: Record<string, string>) {
  let path = endpoint.path
  const params = new URLSearchParams()
  for (const field of endpoint.fields) {
    const value = (values[field.name] ?? '').trim()
    if (!value) continue
    const placeholder = `{${field.name}}`
    if (path.includes(placeholder)) {
      path = path.replace(placeholder, encodeURIComponent(value))
    } else {
      params.set(field.name, value)
    }
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function prettyJson(raw: string) {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

export function ApiConsole() {
  const [activeId, setActiveId] = useState(ENDPOINTS[0].id)
  const [values, setValues] = useState(initialValues)
  const [result, setResult] = useState<ConsoleResult | null>(null)
  const [pending, setPending] = useState(false)
  const [copied, setCopied] = useState(false)

  const endpoint = ENDPOINTS.find((item) => item.id === activeId) ?? ENDPOINTS[0]
  const endpointValues = values[endpoint.id] ?? {}

  function selectEndpoint(id: string) {
    setActiveId(id)
    setResult(null)
    setCopied(false)
  }

  function updateField(name: string, value: string) {
    setValues((previous) => ({
      ...previous,
      [endpoint.id]: { ...previous[endpoint.id], [name]: value },
    }))
  }

  async function sendRequest() {
    const path = buildRequestPath(endpoint, endpointValues)
    const url = `${window.location.origin}${path}`
    setPending(true)
    setCopied(false)
    const startedAt = performance.now()
    try {
      const response = await fetch(url)
      const raw = await response.text()
      setResult({
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        durationMs: Math.round(performance.now() - startedAt),
        path,
        url,
        bodyText: prettyJson(raw),
      })
    } catch (error) {
      setResult({
        ok: false,
        status: 0,
        statusText: 'Network error',
        durationMs: Math.round(performance.now() - startedAt),
        path,
        url,
        bodyText: prettyJson(
          JSON.stringify({
            error: {
              code: 'NETWORK_ERROR',
              message: error instanceof Error ? error.message : 'Request failed',
            },
          }),
        ),
      })
    } finally {
      setPending(false)
    }
  }

  async function copyCurl() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(`curl "${result.url}"`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      console.log('[v0] Clipboard unavailable for cURL copy')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-card/50 p-5">
        <div role="tablist" aria-label="API endpoints" className="flex flex-col gap-1">
          {ENDPOINTS.map((item) => {
            const active = item.id === endpoint.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectEndpoint(item.id)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  active
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <Badge variant="outline" className="border-primary/40 font-mono text-primary">
                  GET
                </Badge>
                <span className="truncate font-mono text-sm">{item.path}</span>
              </button>
            )
          })}
        </div>

        <p className="text-sm leading-relaxed text-muted-foreground">{endpoint.description}</p>

        {endpoint.fields.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {endpoint.fields.map((field) => {
              const inputId = `field-${endpoint.id}-${field.name}`
              return (
                <div key={field.name} className="flex flex-col gap-1.5">
                  <label htmlFor={inputId} className="font-mono text-xs text-muted-foreground">
                    {field.label}
                  </label>
                  {field.options ? (
                    <select
                      id={inputId}
                      value={endpointValues[field.name] ?? ''}
                      onChange={(event) => updateField(field.name, event.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      id={inputId}
                      value={endpointValues[field.name] ?? ''}
                      onChange={(event) => updateField(field.name, event.target.value)}
                      placeholder={field.placeholder}
                      className="h-9 font-mono text-sm"
                    />
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No parameters needed.</p>
        )}

        <Button
          type="button"
          onClick={sendRequest}
          disabled={pending}
          className="self-start rounded-full px-5"
        >
          {pending ? (
            <RotateCwIcon className="animate-spin" data-icon="inline-start" />
          ) : (
            <PlayIcon data-icon="inline-start" />
          )}
          {pending ? 'Sending…' : 'Send request'}
        </Button>
      </div>

      <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border/70 bg-background/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-mono text-xs tracking-[0.15em] text-muted-foreground uppercase">
            Response
          </h3>
          {result && (
            <div className="flex items-center gap-2">
              <Badge
                variant={result.ok ? 'default' : 'destructive'}
                className="font-mono"
              >
                {result.status || 'ERR'} {result.statusText}
              </Badge>
              <span className="font-mono text-xs text-muted-foreground">
                {result.durationMs} ms
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={copyCurl}
                className="text-muted-foreground"
              >
                {copied ? (
                  <CheckIcon data-icon="inline-start" />
                ) : (
                  <CopyIcon data-icon="inline-start" />
                )}
                {copied ? 'Copied' : 'cURL'}
              </Button>
            </div>
          )}
        </div>

        {result ? (
          <>
            <p className="font-mono text-xs break-all text-muted-foreground">{result.path}</p>
            <pre className="max-h-100 overflow-auto rounded-xl border border-border/70 bg-card/60 p-4 font-mono text-xs leading-relaxed text-foreground/90">
              {result.bodyText}
            </pre>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-muted-foreground">
            Pick an endpoint, adjust the parameters, and send a live request — the response
            above comes straight from this site&apos;s API.
          </p>
        )}
      </div>
    </div>
  )
}
