'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookmarkIcon, CalendarDaysIcon, ClapperboardIcon, HouseIcon, SearchIcon, TvIcon } from 'lucide-react'
import { SiteLogo } from '@/components/site-logo'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: HouseIcon, match: (path: string) => path === '/' },
  { href: '/#browse', label: 'Movies', icon: ClapperboardIcon, match: (path: string) => path.startsWith('/movies') || path === '/browse' },
  { href: '/#series', label: 'Series', icon: TvIcon, match: (path: string) => path.startsWith('/tv') },
  { href: '/#new-releases', label: 'New Releases', icon: CalendarDaysIcon, match: (path: string) => path === '/new-releases' },
  { href: '/my-list', label: 'My List', icon: BookmarkIcon, match: (path: string) => path.startsWith('/my-list') },
]

export function SiteHeader() {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-black/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[92px] w-full max-w-[1600px] items-center gap-5 px-4 py-2 sm:px-7">
        <SiteLogo compact />
        <form action="/search" role="search" className="relative ml-auto hidden w-full max-w-[540px] md:block">
          <label htmlFor="header-search" className="sr-only">Search movies</label>
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-white/60" />
          <input id="header-search" name="q" type="search" placeholder="Search" className="h-12 w-full rounded-full border border-white/35 bg-black/70 pl-12 pr-5 text-base outline-none placeholder:text-white/70 focus:border-white/80" />
        </form>
      </div>
      <div className="border-t border-white/10">
        <nav aria-label="Primary navigation" className="mx-auto flex min-h-[64px] w-full max-w-[1450px] items-center justify-start overflow-x-auto px-2">
          <ul className="flex min-w-max items-center justify-around gap-1 sm:w-full sm:gap-2">
            {NAV_ITEMS.map(item => {
              const active = item.match(pathname)
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-w-9 flex-col items-center justify-center gap-1 rounded-sm border-b-[3px] px-1 py-2 text-[0.65rem] font-semibold transition-colors sm:flex-row sm:gap-2 sm:px-4 sm:text-base',
                      active ? 'border-primary text-white' : 'border-transparent text-white/70 hover:text-white',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-[17px] sm:size-[18px]" strokeWidth={1.8} />
                    <span className="inline">{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
      <form action="/search" role="search" className="relative mx-4 mb-3 md:hidden">
        <label htmlFor="mobile-header-search" className="sr-only">Search movies</label>
        <SearchIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60" />
        <input id="mobile-header-search" name="q" type="search" placeholder="Search movies" className="h-10 w-full rounded-full border border-white/20 bg-white/5 pl-10 pr-4 text-sm outline-none placeholder:text-white/50 focus:border-white/60" />
      </form>
    </header>
  )
}
