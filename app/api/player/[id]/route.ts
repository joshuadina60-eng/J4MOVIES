import { NextResponse } from 'next/server'
import { getSource } from '@/lib/catalog'

type RouteContext = { params: Promise<{ id: string }> }

const binaryFlag = (value: string | null | undefined, fallback: '0' | '1') =>
  value === '0' || value === '1' ? value : fallback

function validSubtitleUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (!/\.(srt|vtt)$/i.test(url.pathname)) return null
    return url.toString()
  } catch {
    return null
  }
}

function error(message: string, status = 502) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isSafeInteger(id) || id <= 0) return error('Invalid movie ID.', 400)

  const requestUrl = new URL(request.url)
  const mediaType = requestUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie'

  const season = Number(requestUrl.searchParams.get('season'))
  const episode = Number(requestUrl.searchParams.get('episode'))
  if (mediaType === 'movie' || (Number.isSafeInteger(season) && season > 0 && Number.isSafeInteger(episode) && episode > 0)) {
    const own = await getSource(id, mediaType, season, episode)
    if (own) {
      const playbackUrl = own.src.startsWith('/media/')
        ? `/api/media/${id}.mp4?type=${mediaType}${mediaType === 'tv' ? `&season=${season}&episode=${episode}` : ''}`
        : own.src
      return NextResponse.json({ url: playbackUrl, subtitles: own.subtitles ?? [], provider: 'J4 MOVIES library', type: 'direct' }, { headers: { 'Cache-Control': 'no-store' } })
    }
  }

  if (mediaType === 'tv' && (!Number.isSafeInteger(season) || season < 1 || !Number.isSafeInteger(episode) || episode < 1)) {
    return error('Invalid season or episode.', 400)
  }

  const playerUrl = mediaType === 'tv'
    ? new URL(`https://bingeapi.st/embed/tv/${id}/${season}/${episode}`)
    : new URL(`https://bingeapi.st/embed/movie/${id}`)

  const env = process.env
  playerUrl.searchParams.set('theme', 'dark')
  playerUrl.searchParams.set('color', (env.J4_PLAYER_COLOR?.trim().replace(/^#/, '').match(/^[0-9a-fA-F]{6}$/)?.[0] ?? 'c99a55'))
  playerUrl.searchParams.set('autoplay', binaryFlag(requestUrl.searchParams.get('autoplay'), binaryFlag(env.J4_PLAYER_AUTOPLAY, '1')))
  playerUrl.searchParams.set('welcome', binaryFlag(requestUrl.searchParams.get('welcome'), binaryFlag(env.J4_PLAYER_WELCOME, '1')))
  playerUrl.searchParams.set('skip_intro', binaryFlag(requestUrl.searchParams.get('skip_intro'), binaryFlag(env.J4_PLAYER_SKIP_INTRO, '1')))
  playerUrl.searchParams.set('resume', binaryFlag(requestUrl.searchParams.get('resume'), binaryFlag(env.J4_PLAYER_RESUME, '1')))
  playerUrl.searchParams.set('right_click', '0')
  playerUrl.searchParams.set('download', '0')

  const subLang = (requestUrl.searchParams.get('sub_lang') || env.J4_PLAYER_SUB_LANG || 'en').trim().toLowerCase()
  if (/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(subLang)) {
    playerUrl.searchParams.set('sub_lang', subLang)
  }
  playerUrl.searchParams.set('sub_os', binaryFlag(requestUrl.searchParams.get('sub_os'), binaryFlag(env.J4_PLAYER_SUB_OS, '1')))

  const subUrl = validSubtitleUrl(requestUrl.searchParams.get('sub_url') || env.J4_PLAYER_SUB_URL || null)
  if (subUrl) playerUrl.searchParams.set('sub_url', subUrl)

  const subLabel = (requestUrl.searchParams.get('sub_label') || env.J4_PLAYER_SUB_LABEL || '').trim()
  if (subLabel && subLabel.length <= 80) playerUrl.searchParams.set('sub_label', subLabel)

  const servers = (requestUrl.searchParams.get('servers') || env.J4_PLAYER_SERVERS || '')
    .split(',')
    .map(value => value.trim())
    .filter(value => /^\d{1,3}$/.test(value))
  if (servers.length) playerUrl.searchParams.set('servers', servers.join(','))

  return NextResponse.json(
    {
      url: playerUrl.toString(),
      subtitles: [],
      provider: 'external-player',
      type: 'embed',
      fallback: 'provider',
      mediaType,
      ...(mediaType === 'tv' ? { season, episode } : {}),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
