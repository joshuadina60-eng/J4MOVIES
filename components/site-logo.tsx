import Image from 'next/image'
import Link from 'next/link'

export function SiteLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="J4 MOVIES home"
      className="group inline-flex items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
    >
      <Image
        src="/icon.svg"
        alt=""
        aria-hidden="true"
        width={compact ? 54 : 64}
        height={compact ? 54 : 64}
        priority
        className="shrink-0 transition-transform duration-300 group-hover:scale-105"
      />
      <span className="flex flex-col leading-none">
        <span className="bg-linear-to-b from-white via-[#d7d9dc] to-[#777b80] bg-clip-text font-sans text-2xl font-black italic tracking-[-0.06em] text-transparent drop-shadow-[0_1px_0_#fff3] sm:text-4xl">
          J4 MOVIES
        </span>
        {!compact && (
          <span className="mt-1.5 text-[0.55rem] font-semibold tracking-[0.3em] text-muted-foreground uppercase">
            CINEMA
          </span>
        )}
      </span>
    </Link>
  )
}
