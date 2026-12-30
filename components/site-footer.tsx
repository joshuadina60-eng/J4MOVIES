import { SiteLogo } from '@/components/site-logo'
import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-black">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <SiteLogo compact />
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5 text-sm text-white/65">
          <Link className="hover:text-white" href="/downloads">Downloads</Link>
          <Link className="hover:text-white" href="/admin">Admin panel</Link>
        </nav>
      </div>
    </footer>
  )
}
