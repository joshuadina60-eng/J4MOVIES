import Link from 'next/link'
import { ArrowRightIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const SNIPPET = `GET /api/movies?collection=top_rated&page=1

{
  "data": [
    {
      "id": 278,
      "title": "The Shawshank Redemption",
      "year": "1994",
      "rating": 8.7,
      "posterUrl": "https://image.tmdb.org/t/p/w500/..."
    }
  ],
  "meta": { "page": 1, "totalPages": 500, "totalResults": 10000 }
}`

export function ApiCallout() {
  return (
    <section className="border-t border-border/70 bg-card/40">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-16 sm:px-8 md:grid-cols-[1fr_1.1fr] md:items-center md:py-20">
        <div className="flex flex-col items-start gap-4">
          <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">
            Your own API
          </p>
          <h2 className="font-serif text-4xl font-bold text-balance sm:text-5xl">
            Every poster here is served by this site&apos;s API.
          </h2>
          <p className="max-w-md text-base leading-relaxed text-muted-foreground">
            The catalog, search and film pages all read through a small REST API that lives in
            this app. Call it from anywhere — no key required, and the TMDB credential never
            leaves the server.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/developers" className={cn(buttonVariants({ size: 'lg' }), 'h-10 rounded-full px-5')}>
              Read the API docs
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-border/70 bg-background/70 p-5 shadow-2xl shadow-black/30">
          <div className="flex items-center gap-1.5 pb-4" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-accent" />
            <span className="size-2.5 rounded-full bg-primary/70" />
            <span className="size-2.5 rounded-full bg-muted-foreground/40" />
          </div>
          <pre className="font-mono text-[13px] leading-relaxed text-foreground/85">
            <code>{SNIPPET}</code>
          </pre>
        </div>
      </div>
    </section>
  )
}
