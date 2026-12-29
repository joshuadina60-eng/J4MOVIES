import { SiteLogo } from '@/components/site-logo'

export function SiteFooter() {
  return (
    <footer className="border-t border-primary/20 bg-card/30">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <SiteLogo compact />
        <div className="flex max-w-md flex-col gap-2 text-xs leading-relaxed text-muted-foreground sm:text-right">
          <p>
            Film metadata and artwork from TMDB. This product uses the TMDB API but is not
            endorsed or certified by TMDB.
          </p>
        </div>
      </div>
    </footer>
  )
}
