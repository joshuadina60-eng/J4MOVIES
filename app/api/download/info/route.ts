import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { allowedHosts, inputFor, mediaRoot } from '@/lib/catalog'
import { downloadProcessingAvailable } from '@/lib/config'
import { assessPlayability, extensionOf, validateRemoteVideoUrl } from '@/lib/media-rules'
import { ProbeError, probeLocalFile, type MediaProbe } from '@/lib/probe'
import { resolveSource } from '@/lib/sources'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: noStore })

const querySchema = z.object({
  id: z.coerce.number().int().min(1).max(999_999_999_999),
  type: z.enum(['movie', 'tv']).default('movie'),
  season: z.coerce.number().int().min(1).max(200).optional(),
  episode: z.coerce.number().int().min(1).max(5000).optional(),
})

/**
 * Reports what is actually available for download for the resolved source
 * (primary authorised source first, admin upload second). A title is only
 * reported downloadable when a registered file exists; nothing is advertised
 * for titles without one.
 */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) return fail('Invalid content id or episode.', 400)
  const { id, type, season, episode } = parsed.data
  if (type === 'tv' && (!season || !episode)) return fail('TV downloads need a season and episode number.', 400)

  const resolved = await resolveSource(id, type, season, episode)
  if (!resolved) {
    return fail('No authorised downloadable file is configured for this title or episode.', 404)
  }
  const { source } = resolved
  const canProcess = downloadProcessingAvailable()
  const fileQuery = new URLSearchParams({ id: String(id), type })
  if (type === 'tv' && season && episode) {
    fileQuery.set('season', String(season))
    fileQuery.set('episode', String(episode))
  }
  const directUrl = `/api/download/file?${fileQuery.toString()}`
  const directProcessing = 'Your browser saves the authorised library file directly from J4 MOVIES storage.'

  if (source.blob) {
    const direct = !canProcess
    return NextResponse.json(
      {
        available: true,
        direct,
        directUrl: direct ? directUrl : undefined,
        title: source.title,
        year: source.year,
        metadata: {
          container: extensionOf(source.blob.pathname || source.blob.url).slice(1).toUpperCase() || 'VIDEO',
          size: source.blob.bytes ?? null,
          duration: null,
          video: null,
          audio: [],
          subtitles: source.subtitles?.length ?? 0,
          remote: true,
        },
        playable: null,
        playableReason: null,
        processing: direct
          ? directProcessing
          : 'FFmpeg downloads the stored file, applies the watermark and prepares a verified MP4.',
      },
      { headers: noStore },
    )
  }

  if (source.src.startsWith('/media/')) {
    try {
      const root = await realpath(mediaRoot()).catch(() => mediaRoot())
      const file = await realpath(inputFor(source.src))
      if (!file.startsWith(root + path.sep)) return fail('Invalid media path.', 400)
      const info = await stat(file)
      if (!info.isFile()) return fail('The authorised source file is missing on this server.', 422)

      // Hosts without FFmpeg/FFprobe (serverless) cannot inspect or transcode
      // the file, but the registered file itself can still be delivered.
      const directFallback = () =>
        NextResponse.json(
          {
            available: true,
            direct: true,
            directUrl,
            title: source.title,
            year: source.year,
            metadata: {
              container: extensionOf(file).slice(1).toUpperCase() || 'VIDEO',
              size: info.size,
              duration: null,
              video: null,
              audio: [],
              subtitles: source.subtitles?.length ?? 0,
            },
            playable: null,
            playableReason: null,
            processing: directProcessing,
          },
          { headers: noStore },
        )

      if (!canProcess) return directFallback()

      let probe: MediaProbe
      try {
        probe = await probeLocalFile(file)
      } catch (error) {
        if (error instanceof ProbeError && error.code === 'ffprobe-missing') return directFallback()
        throw error
      }

      const assessment = assessPlayability({
        container: probe.container,
        videoCodec: probe.video?.codec ?? null,
        audioCodecs: probe.audio,
      })
      return NextResponse.json(
        {
          available: true,
          direct: false,
          title: source.title,
          year: source.year,
          metadata: {
            container: probe.container,
            size: probe.size,
            duration: probe.duration,
            video: probe.video,
            audio: probe.audio,
            subtitles: probe.subtitles,
          },
          playable: assessment.playable,
          playableReason: assessment.reason ?? null,
          processing: 'FFmpeg prepares a verified H.264/AAC MP4 for download.',
        },
        { headers: noStore },
      )
    } catch (error) {
      console.error('[J4] Download info failed:', error instanceof Error ? error.message : error)
      return fail('The authorised source file is missing or could not be inspected.', 422)
    }
  }

  // Remote sources (primary authorised files or approved direct links) are not
  // downloaded just to inspect them; report what the host reveals.
  const url = validateRemoteVideoUrl(source.src, allowedHosts())
  if (!url) return fail('The registered remote source is not allowed.', 403)
  let size: number | null = null
  let reachable = false
  try {
    const head = await fetch(url, { method: 'HEAD', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    const length = Number(head.headers.get('content-length') || 0)
    reachable = head.ok
    size = head.ok && Number.isFinite(length) && length > 0 ? length : null
  } catch {
    reachable = false
  }

  const direct = !canProcess
  return NextResponse.json(
    {
      available: true,
      direct,
      directUrl: direct ? directUrl : undefined,
      title: source.title,
      year: source.year,
      metadata: {
        container: extensionOf(url.pathname).slice(1).toUpperCase() || 'VIDEO',
        size,
        duration: null,
        video: null,
        audio: [],
        subtitles: source.subtitles?.length ?? 0,
        remote: true,
      },
      playable: null,
      playableReason: reachable ? null : 'The authorised source did not respond to a metadata request, so the file may be temporarily unavailable.',
      processing: direct
        ? directProcessing
        : 'FFmpeg downloads the source, applies the watermark and prepares a verified MP4.',
    },
    { headers: noStore },
  )
}
