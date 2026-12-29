'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import {
  BellIcon,
  ClapperboardIcon,
  DownloadIcon,
  HouseIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react'
import { SiteLogo } from '@/components/site-logo'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: HouseIcon, match: (path: string) => path === '/' },
  { href: '/#browse', label: 'Movies', icon: ClapperboardIcon, match: (path: string) => path.startsWith('/movies') || path === '/' },
  { href: '/search', label: 'Search', icon: SearchIcon, match: (path: string) => path.startsWith('/search') },
  { href: '/downloads', label: 'Downloads', icon: DownloadIcon, match: (path: string) => path.startsWith('/downloads') },
]

export function SiteHeader() {
  const pathname = usePathname()
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-black/70 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[76px] w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-7">
        <SiteLogo compact />
        <nav aria-label="Primary navigation" className="min-w-0">
          <ul className="flex items-center gap-0.5 sm:gap-2">
            {NAV_ITEMS.map((item) => {
              const active = item.match(pathname)
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-w-9 flex-col items-center justify-center gap-1 rounded-full px-2 py-2.5 text-xs transition-colors sm:flex-row sm:gap-2 sm:px-4',
                      active ? 'bg-white/10 text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-[18px] sm:size-5" strokeWidth={1.7} />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                </li>
              )
            })}
            <li className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
                className={cn('relative flex size-10 items-center justify-center rounded-md transition-colors hover:bg-muted/70', notificationsOpen ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
              >
                {notificationsOpen ? <XIcon className="size-5" /> : <BellIcon className="size-5" strokeWidth={1.7} />}
                <span className="absolute right-2 top-2 size-1.5 rounded-full bg-primary" />
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 top-[calc(100%+12px)] z-[60] w-[min(19rem,calc(100vw-2rem))] rounded-lg border border-primary/20 bg-card p-4 shadow-2xl">
                  <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
                    <h2 className="font-serif text-lg font-semibold">Notifications</h2>
                    <span className="text-[0.6rem] uppercase tracking-widest text-primary">J4 MOVIES</span>
                  </div>
                  <p className="text-sm font-medium">Welcome to J4 MOVIES</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Your movie updates and new site announcements will appear here.</p>
                  <p className="mt-3 text-[0.65rem] text-muted-foreground">You’re all caught up.</p>
                </div>
              )}
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
