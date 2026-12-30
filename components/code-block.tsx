import { cn } from '@/lib/utils'

export function CodeBlock({
  children,
  className,
}: {
  children: string
  className?: string
}) {
  return (
    <pre
      className={cn(
        'overflow-x-auto rounded-xl border border-border/70 bg-card/60 p-4 font-mono text-[13px] leading-relaxed text-foreground/90',
        className,
      )}
    >
      <code>{children}</code>
    </pre>
  )
}
