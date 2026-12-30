import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeAdmin, canMutateWithSession } from '@/lib/admin-guard'
import { clientIp } from '@/lib/api'
import { allowedHosts, listSources, patchSource, readCatalog, removeSource } from '@/lib/catalog'
import { MEDIA_MANAGEMENT_UNAVAILABLE, mediaManagementAvailable } from '@/lib/config'
import {
  isValidCatalogKey,
  MAX_SUBTITLE_CHARS,
  MAX_SUBTITLE_TRACKS,
  normalizeVtt,
  validatePosterUrl,
  type CatalogSource,
  type SourceOrigin,
} from '@/lib/media-rules'
import { getPrimarySources, primarySourcesUrl } from '@/lib/primary-sources'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: noStore })

type AdminSourceView = {
  key: string
  title: string
  year: number
  rights: string
  src: string
  kind: 'local' | 'blob' | 'remote'
  file: string | null
  bytes: number | null
  exists: boolean
  subtitles: number
  origin: SourceOrigin
  manageable: boolean
  shadowed?: boolean
  custom?: boolean
  description?: string
  poster?: string
}

/**
 * Admin inventory of every catalogue source, clearly separated into:
 *  - origin "primary": configured authorised media sources (read-only here), and
 *  - origin "upload": secondary administrator uploads for titles the primary
 *    system does not carry (editable/removable here).
 */
export async function GET(request: NextRequest) {
  if (!authorizeAdmin(request)) return fail('Admin authorisation is required.', 401)
  try {
    const [primary, uploads, uploadCatalog] = await Promise.all([
      getPrimarySources().catch((): Record<string, CatalogSource> => ({})),
      listSources(),
      readCatalog().catch((): Record<string, CatalogSource> => ({})),
    ])

    const primaryViews: AdminSourceView[] = Object.entries(primary).map(([key, source]) => {
      let host = ''
      try {
        host = new URL(source.src).hostname
      } catch {
        host = ''
      }
      return {
        key,
        title: source.title,
        year: source.year,
        rights: source.rights,
        src: source.src,
        kind: 'remote',
        file: host || null,
        bytes: null,
        exists: true,
        subtitles: source.subtitles?.length ?? 0,
        origin: 'primary',
        manageable: false,
      }
    })

    const uploadViews: AdminSourceView[] = uploads.map((source) => {
      const entry = uploadCatalog[source.key]
      return {
        ...source,
        origin: 'upload',
        manageable: true,
        shadowed: Object.prototype.hasOwnProperty.call(primary, source.key),
        ...(entry?.meta?.custom ? { custom: true } : {}),
        ...(entry?.meta?.description ? { description: entry.meta.description } : {}),
        ...(entry?.meta?.poster ? { poster: entry.meta.poster } : {}),
      }
    })

    const data = [...primaryViews, ...uploadViews].sort(
      (a, b) =>
        Number(b.origin === 'primary') - Number(a.origin === 'primary') ||
        a.title.localeCompare(b.title) ||
        a.key.localeCompare(b.key),
    )

    return NextResponse.json(
      {
        data,
        mediaManagement: mediaManagementAvailable(),
        primary: {
          configured: primaryViews.length > 0,
          count: primaryViews.length,
          remoteManifest: Boolean(primarySourcesUrl()),
        },
      },
      { headers: noStore },
    )
  } catch (error) {
    console.error('[J4] Could not list media sources:', error instanceof Error ? error.message : error)
    return fail('The media catalog could not be read.', 500)
  }
}

const patchSchema = z.object({
  key: z.string().min(1).max(40),
  description: z.string().max(4000).optional(),
  poster: z.string().max(2048).nullable().optional(),
  addSubtitles: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        lang: z.string().trim().regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, 'language must be a code such as en'),
        vtt: z.string().min(1).max(MAX_SUBTITLE_CHARS + 10),
      }),
    )
    .min(1)
    .max(MAX_SUBTITLE_TRACKS)
    .optional(),
})

/** Adds the optional secondary metadata (description, poster, subtitle files) to an admin upload. */
export async function PATCH(request: NextRequest) {
  if (!authorizeAdmin(request)) return fail('Admin authorisation is required.', 401)
  if (!canMutateWithSession(request)) return fail('Cross-origin admin requests are not allowed.', 403)
  if (!mediaManagementAvailable()) return fail(MEDIA_MANAGEMENT_UNAVAILABLE, 501)

  const limit = rateLimit(`admin-source-patch:${clientIp(request)}`, 60, 60_000)
  if (!limit.allowed) return fail('Too many admin requests. Slow down.', 429)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail('Invalid details payload.', 400)
  }
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message || 'Invalid title details.', 400)
  }
  const { key, description, poster, addSubtitles } = parsed.data
  if (!isValidCatalogKey(key)) return fail('Invalid catalog key.', 400)

  const primary: Record<string, CatalogSource> = await getPrimarySources().catch(() => ({}))
  if (Object.prototype.hasOwnProperty.call(primary, key)) {
    return fail('This title is served by the primary source and cannot be modified as an upload.', 409)
  }

  let cleanPoster: string | null | undefined
  if (poster === null) cleanPoster = null
  else if (typeof poster === 'string' && poster.trim()) {
    const validated = validatePosterUrl(poster.trim(), allowedHosts())
    if (!validated) return fail('Poster images must be an uploaded poster or an HTTPS image on an approved host.', 400)
    cleanPoster = validated
  }

  let newTracks: { label: string; lang: string; vtt: string }[] = []
  if (addSubtitles) {
    for (const track of addSubtitles) {
      const vtt = normalizeVtt(track.vtt)
      if (!vtt) return fail(`The subtitle file for "${track.label}" is empty, too large or not valid WebVTT/SRT.`, 400)
      newTracks.push({ label: track.label, lang: track.lang, vtt })
    }
  }

  try {
    const existing = (await readCatalog())[key]
    if (!existing) return fail('No administrator upload matches that key.', 404)

    // Same label + language replaces the earlier track; otherwise tracks append up to the limit.
    const mergedTracks = [...(existing.subtitles ?? [])]
    for (const track of newTracks) {
      const index = mergedTracks.findIndex((item) => item.label === track.label && item.lang === track.lang)
      if (index >= 0) mergedTracks[index] = track
      else mergedTracks.push(track)
    }
    if (mergedTracks.length > MAX_SUBTITLE_TRACKS) {
      return fail(`A title can carry at most ${MAX_SUBTITLE_TRACKS} subtitle tracks.`, 400)
    }

    const updated = await patchSource(key, (source) => {
      const meta = { ...(source.meta ?? {}) }
      if (description !== undefined) {
        const trimmed = description.trim().slice(0, 2000)
        if (trimmed) meta.description = trimmed
        else delete meta.description
      }
      if (cleanPoster === null) delete meta.poster
      else if (cleanPoster) meta.poster = cleanPoster

      return {
        ...source,
        ...(mergedTracks.length > 0 ? { subtitles: mergedTracks } : {}),
        ...(Object.keys(meta).length > 0 ? { meta } : {}),
      }
    })
    if (!updated) return fail('No administrator upload matches that key.', 404)
    return NextResponse.json(
      {
        ok: true,
        key,
        subtitles: updated.subtitles?.length ?? 0,
        hasDescription: Boolean(updated.meta?.description),
        hasPoster: Boolean(updated.meta?.poster),
      },
      { headers: noStore },
    )
  } catch (error) {
    console.error('[J4] Could not update upload details:', error instanceof Error ? error.message : error)
    return fail('Could not save the title details.', 500)
  }
}

export async function DELETE(request: NextRequest) {
  if (!authorizeAdmin(request)) return fail('Admin authorisation is required.', 401)
  if (!canMutateWithSession(request)) return fail('Cross-origin admin requests are not allowed.', 403)
  if (!mediaManagementAvailable()) return fail(MEDIA_MANAGEMENT_UNAVAILABLE, 501)

  const limit = rateLimit(`admin-sources:${clientIp(request)}`, 30, 60_000)
  if (!limit.allowed) return fail('Too many admin requests. Slow down.', 429)

  const key = request.nextUrl.searchParams.get('key') || ''
  if (!isValidCatalogKey(key)) return fail('Invalid catalog key.', 400)

  const primary: Record<string, CatalogSource> = await getPrimarySources().catch(() => ({}))
  if (Object.prototype.hasOwnProperty.call(primary, key)) {
    return fail('Primary sources are managed by the server configuration and cannot be removed here.', 409)
  }

  try {
    const result = await removeSource(key)
    if (!result.removed) return fail('No administrator upload matches that key.', 404)
    return NextResponse.json({ ok: true, ...result }, { headers: noStore })
  } catch (error) {
    console.error('[J4] Could not remove media source:', error instanceof Error ? error.message : error)
    return fail('The source could not be removed from the catalog.', 500)
  }
}
