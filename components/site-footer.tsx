import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-start sm:justify-between sm:px-8">
        <p className="text-sm text-muted-foreground">
          <span className="font-serif text-base font-semibold text-foreground">J4 MOVIES</span>
          {' '}— films worth watching.
        </p>
        <div className="flex max-w-md flex-col gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <p>
            Film metadata and artwork from TMDB. This product uses the TMDB API but is not
            endorsed or certified by TMDB.
          </p>
          <p>
            <Link href="/developers" className="text-primary underline-offset-4 hover:underline">
              Read the API docs
            </Link>
          </p>
        </div>
      </div>
    </footer>
  )
}
