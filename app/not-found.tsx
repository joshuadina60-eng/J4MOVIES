import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function NotFound() {
  return (
    <div className="panel mx-auto my-8 flex min-h-[60vh] w-[calc(100%-2rem)] max-w-4xl flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">404</p>
      <h1 className="font-serif text-3xl sm:text-4xl">This reel is missing</h1>
      <p className="max-w-md text-base leading-relaxed text-muted-foreground">
        The film you were looking for isn&apos;t in the catalog.
      </p>
      <Link href="/" className={cn(buttonVariants(), 'mt-2 rounded-full px-5')}>
        Back to the catalog
      </Link>
    </div>
  )
}
