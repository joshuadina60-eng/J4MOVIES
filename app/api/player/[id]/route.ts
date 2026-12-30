import { NextResponse } from 'next/server'
import { resolveSource } from '@/lib/sources'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

const noStore = { 'Cache-Control': 'no-store' }

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: noStore })
}

/**
 * Playback resolves through the source priority chain: the configured primary
 * (authorised) media source first, then an administrator upload for titles the
 * primary system does not carry. The response only ever exposes our own
 * playback endpoint — provider names and storage URLs stay server-side.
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

  const resolved = await resolveSource(id, mediaType, season, episode)
  if (!resolved) {
    return fail('This title is not available to stream on J4 MOVIES yet.', 404)
  }
  const { source } = resolved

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

  // Playback always goes through our own endpoint; it internally redirects to
  // Blob storage or streams from the authorised source.
  return NextResponse.json(
    {
      url: `/api/media/${id}?${query.toString()}`,
      subtitles,
      provider: 'J4 MOVIES',
      type: 'direct',
      title: source.title,
    },
    { headers: noStore },
  )
}
