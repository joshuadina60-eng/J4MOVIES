'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Films', match: (path: string) => path === '/' || path.startsWith('/movies') },
  { href: '/search', label: 'Search', match: (path: string) => path.startsWith('/search') },
  { href: '/developers', label: 'API', match: (path: string) => path.startsWith('/developers') },
]

export function SiteHeader() {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="group flex items-baseline gap-2" aria-label="J4 MOVIES home">
          <span className="font-serif text-2xl font-bold tracking-tight">J4 MOVIES</span>
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-accent transition-transform duration-300 group-hover:scale-150"
          />
        </Link>
        <nav aria-label="Primary">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = item.match(pathname)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-block rounded-full px-3 py-1.5 text-sm transition-colors',
                      active
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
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
