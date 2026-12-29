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
        width={compact ? 36 : 44}
        height={compact ? 36 : 44}
        priority
        className="shrink-0 transition-transform duration-300 group-hover:scale-105"
      />
      <span className="flex flex-col leading-none">
        <span className="font-serif text-xl font-bold tracking-[0.12em] text-foreground sm:text-2xl">
          J4 <span className="text-primary">MOVIES</span>
        </span>
        {!compact && (
          <span className="mt-1.5 text-[0.55rem] font-semibold tracking-[0.3em] text-muted-foreground uppercase">
            The picture house
          </span>
        )}
      </span>
    </Link>
  )
}
