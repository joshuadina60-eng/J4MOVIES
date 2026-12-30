'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { BookmarkXIcon } from 'lucide-react'
import { MyListToggle } from '@/components/my-list-toggle'
import type { MovieSummary, TvSummary } from '@/lib/types'

type SavedTitle = (MovieSummary | TvSummary) & { mediaType: 'movie' | 'tv' }
const KEY = 'j4-movies-my-list-v1'

export function MyListPage() {
  const [items, setItems] = useState<SavedTitle[]>([])
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const load = () => {
      try { setItems(JSON.parse(localStorage.getItem(KEY) || '[]') as SavedTitle[]) } catch { setItems([]) }
      setReady(true)
    }
    load()
    window.addEventListener('j4-list-updated', load)
    window.addEventListener('storage', load)
    return () => { window.removeEventListener('j4-list-updated', load); window.removeEventListener('storage', load) }
  }, [])

  return <section className="mx-auto min-h-[65vh] w-full max-w-[1500px] px-4 py-10 sm:px-7">
    <h1 className="text-3xl font-black sm:text-4xl">My List</h1>
    <p className="mt-2 text-sm text-white/60">Your saved movies and series on this device.</p>
    {!ready ? <p className="mt-8 text-sm text-white/60">Loading your list…</p> : items.length ? <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">{items.map(item => {
      const title = 'name' in item ? item.name : item.title
      const href = item.mediaType === 'tv' ? `/tv/${item.id}` : `/movies/${item.id}`
      return <article key={`${item.mediaType}-${item.id}`} className="relative min-w-0">
        <Link href={href} className="block">
          <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5">{item.posterUrl && <Image src={item.posterUrl} alt={`${title} poster`} fill sizes="(max-width: 640px) 45vw, 180px" className="object-cover" />}</div>
          <h2 className="mt-2 truncate text-sm font-semibold">{title}</h2>
          <p className="text-xs text-white/50">{item.year || 'Year unavailable'}</p>
        </Link>
        <div className="absolute right-2 top-2"><MyListToggle movie={item} /></div>
      </article>
    })}</div> : <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center"><BookmarkXIcon className="mx-auto size-9 text-white/45" /><p className="mt-3 font-semibold">Your list is empty</p><p className="mt-1 text-sm text-white/55">Use the bookmark icon on any movie or series to save it here.</p><Link href="/#browse" className="pill pill-solid mt-5">Explore titles</Link></div>}
  </section>
}
