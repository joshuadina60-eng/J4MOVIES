import { NextResponse } from 'next/server'

type RouteContext = { params: Promise<{ id: string }> }

function error(message: string, status = 502) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isSafeInteger(id) || id <= 0) return error('Invalid movie ID.', 400)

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
    preferred_server: '0',
    player_sources_toggle_type: '2',
  })

  try {
    const response = await fetch(`https://getsuperembed.link/?${providerParams.toString()}`, {
      headers: { Accept: 'text/plain, */*' },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) return error('The streaming provider is temporarily unavailable.')
    const result = (await response.text()).trim()
    // SuperEmbed's endpoint returns the player URL as plain text. Never redirect to
    // an arbitrary protocol or a URL supplied by the browser.
    if (!/^https:\/\//i.test(result)) {
      return error(result ? 'No playable source was returned for this title.' : 'No streaming source was returned.')
    }
    let playerUrl: URL
    try { playerUrl = new URL(result) } catch { return error('The streaming provider returned an invalid player URL.') }
    if (playerUrl.protocol !== 'https:') return error('The streaming provider returned an unsafe player URL.')
    return NextResponse.json(
      { url: playerUrl.toString() },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (reason) {
    console.error('Player provider request failed:', reason)
    return error('Could not contact the streaming provider. Please try again.')
  }
}
