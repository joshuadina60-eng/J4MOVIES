'use client'

import { Button } from '@/components/ui/button'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-6xl flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-xs font-medium tracking-[0.2em] text-primary uppercase">Intermission</p>
      <h1 className="font-serif text-4xl font-bold">The projector jammed</h1>
      <p className="max-w-md text-base leading-relaxed text-muted-foreground">
        We couldn&apos;t load this page. Check the connection and try again.
      </p>
      <Button variant="outline" onClick={reset} className="mt-2 rounded-full px-5">
        Try again
      </Button>
    </div>
  )
}
