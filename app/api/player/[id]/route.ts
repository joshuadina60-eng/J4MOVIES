import { NextResponse } from 'next/server'
import { getSource } from '@/lib/catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

const noStore = { 'Cache-Control': 'no-store' }

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: noStore })
}

/**
 * Playback only ever comes from the server-side library: a file in the public
 * Vercel Blob store, a local `/media` file, or an HTTPS file on a host the
 * administrator allow-listed. Titles without a registered, rights-cleared
 * source return 404 instead of a third-party embed. Blob files play straight
 * from the CDN URL so no function proxies the video bytes.
 */
export async function GET(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isSafeInteger(id) || id <= 0) return fail('Invalid title id.', 400)

  const requestUrl = new URL(request.url)
  const mediaType = requestUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(requestUrl.searchParams.get('season'))
  const episode = Number(requestUrl.searchParams.get('episode'))

  if (mediaType === 'tv' && (!Number.isSafeInteger(season) || season < 1 || !Number.isSafeInteger(episode) || episode < 1)) {
    return fail('Invalid season or episode.', 400)
  }

  const source = await getSource(id, mediaType, season, episode)
  if (!source) {
    return fail('This title is not available in the J4 MOVIES library yet.', 404)
  }

  const query = new URLSearchParams({ type: mediaType })
  if (mediaType === 'tv') {
    query.set('season', String(season))
    query.set('episode', String(episode))
  }

  // English tracks are listed first so they are the default caption choice,
  // while each entry keeps its original catalog index for subtitle lookup.
  const isEnglish = (track: { label: string; lang: string }) =>
    /^en(?:[-_]|$)/i.test(track.lang.trim()) || /\benglish\b/i.test(track.label)

  const subtitles = (source.subtitles ?? [])
    .map((track, index) => ({ track, index }))
    .sort((a, b) => Number(isEnglish(b.track)) - Number(isEnglish(a.track)))
    .map(({ track, index }) => ({
      label: track.label,
      lang: track.lang,
      src: `/api/media/${id}?sid=${index}&${query.toString()}`,
    }))

  const url = source.blob ? source.blob.url : `/api/media/${id}?${query.toString()}`

  return NextResponse.json(
    {
      url,
      subtitles,
      provider: 'J4 MOVIES library',
      type: 'direct',
      title: source.title,
    },
    { headers: noStore },
  )
}
