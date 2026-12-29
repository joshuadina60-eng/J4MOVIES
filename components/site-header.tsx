'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SiteLogo } from '@/components/site-logo'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Films', match: (path: string) => path === '/' || path.startsWith('/movies') },
  { href: '/search', label: 'Search', match: (path: string) => path.startsWith('/search') },
  { href: '/downloads', label: 'Downloads', match: (path: string) => path.startsWith('/downloads') },
]

export function SiteHeader() {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-50 border-b border-primary/20 bg-background/95 shadow-[0_8px_30px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md">
      <div className="mx-auto flex min-h-20 w-full max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <SiteLogo compact />
        <nav aria-label="Primary">
          <ul className="flex items-center gap-1 sm:gap-3">
            {NAV_ITEMS.map((item) => {
              const active = item.match(pathname)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-block rounded-sm border-b-2 px-3 py-2 text-xs font-semibold tracking-[0.16em] uppercase transition-colors sm:px-4',
                      active
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:border-primary/50 hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </header>
  )
}
