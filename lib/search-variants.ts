/** Shorter forms of a query, tried in order when the exact one finds nothing. */
export function searchVariants(query: string): string[] {
  const words = query.trim().split(/\s+/)
  const variants: string[] = []
  for (let end = words.length - 1; end > 0; end--) variants.push(words.slice(0, end).join(' '))
  const byLength = [...words].sort((a, b) => b.length - a.length)
  if (words.length > 1) variants.push(...byLength.filter(word => word.length >= 3))
  const longest = byLength[0] ?? ''
  for (let length = longest.length - 1; length >= Math.max(3, longest.length - 3); length--) variants.push(longest.slice(0, length))
  return [...new Set(variants)].filter(value => value !== query).slice(0, 6)
}
