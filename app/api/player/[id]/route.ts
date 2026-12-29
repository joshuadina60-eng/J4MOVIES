import { NextResponse } from 'next/server'
import { getSource } from '@/lib/catalog'

type RouteContext = { params: Promise<{ id: string }> }

function error(message: string, status = 502) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isSafeInteger(id) || id <= 0) return error('Invalid movie ID.', 400)

  const own = await getSource(id)
  if (own) return NextResponse.json({ url: own.src, subtitles: own.subtitles ?? [] }, { headers: { 'Cache-Control': 'no-store' } })

  const incoming = new URL(request.url)
  const season = incoming.searchParams.get('season')
  const episode = incoming.searchParams.get('episode')
  if ((season && (!/^\d+$/.test(season) || Number(season) < 1)) ||
      (episode && (!/^\d+$/.test(episode) || Number(episode) < 1))) {
    return error('Invalid season or episode.', 400)
  }

  const providerParams = new URLSearchParams({
    video_id: String(id),
    tmdb: '1',
    season: season ?? '0',
    episode: episode ?? '0',
    player_font: 'Poppins',
    player_bg_color: '000000',
    player_font_color: 'ffffff',
    player_primary_color: '34cfeb',
    player_secondary_color: '6900e0',
    player_loader: '1',
    // Ask the provider to use its default source and hide its source selector.
    // The provider may ignore these preferences or still show its own UI.
    preferred_server: '0',
    player_sources_toggle_type: '0',
  })

  try {
    const response = await fetch(`https://getsuperembed.link/?${providerParams.toString()}`, {
      headers: { Accept: 'text/plain, */*' },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) return error('This movie cannot be played right now. Please try again.')
    const result = (await response.text()).trim()
    // SuperEmbed's endpoint returns the player URL as plain text. Never redirect to
    // an arbitrary protocol or a URL supplied by the browser.
    if (!/^https:\/\//i.test(result)) {
      return error('This movie cannot be played right now. Please try again.')
    }
    let playerUrl: URL
    try { playerUrl = new URL(result) } catch { return error('This movie cannot be played right now. Please try again.') }
    if (playerUrl.protocol !== 'https:') return error('This movie cannot be played right now. Please try again.')
    return NextResponse.json(
      { url: playerUrl.toString() },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (reason) {
    console.error('Player provider request failed:', reason)
    return error('This movie cannot be played right now. Please try again.')
  }
}
