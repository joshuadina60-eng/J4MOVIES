'use client'

import { useEffect, useState } from 'react'
import { BookmarkIcon, BookmarkCheckIcon } from 'lucide-react'
import type { MovieSummary, TvSummary } from '@/lib/types'

const KEY = 'j4-movies-my-list-v1'
type SavedTitle = (MovieSummary | TvSummary) & { mediaType: 'movie' | 'tv' }

export function MyListToggle({ movie }: { movie: MovieSummary | TvSummary }) {
  const isSeries = 'name' in movie
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    try {
      const items = JSON.parse(localStorage.getItem(KEY) || '[]') as SavedTitle[]
      setSaved(items.some(item => item.id === movie.id && item.mediaType === (isSeries ? 'tv' : 'movie')))
    } catch { setSaved(false) }
  }, [movie.id, isSeries])

  function toggle() {
    try {
      const items = JSON.parse(localStorage.getItem(KEY) || '[]') as SavedTitle[]
      const mediaType = isSeries ? 'tv' : 'movie'
      const exists = items.some(item => item.id === movie.id && item.mediaType === mediaType)
      const next = exists
        ? items.filter(item => !(item.id === movie.id && item.mediaType === mediaType))
        : [...items, { ...movie, mediaType } as SavedTitle]
      localStorage.setItem(KEY, JSON.stringify(next))
      setSaved(!exists)
      window.dispatchEvent(new Event('j4-list-updated'))
    } catch { /* Private browsing or storage limits: leave the control usable without a false success. */ }
  }

  const title = isSeries ? (movie as TvSummary).name : (movie as MovieSummary).title
  const label = `${saved ? 'Remove' : 'Add'} ${title} ${saved ? 'from' : 'to'} My List`

  return <button type="button" onClick={toggle} aria-pressed={saved} aria-label={label} className="absolute right-2 top-2 z-10 flex size-9 items-center justify-center rounded-full border border-white/30 bg-black/75 text-white shadow-lg backdrop-blur hover:bg-black">
    {saved ? <BookmarkCheckIcon className="size-4" /> : <BookmarkIcon className="size-4" />}
  </button>
}
