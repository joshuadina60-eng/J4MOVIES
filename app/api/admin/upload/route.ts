import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeAdmin, canMutateWithSession } from '@/lib/admin-guard'
import { clientIp, parseQuery } from '@/lib/api'
import { deleteBlobFile, getBlobFile } from '@/lib/blob-media'
import {
  allowedHosts,
  mediaRoot,
  readCatalog,
  upsertNextCustomSource,
  upsertSource,
  type CatalogSource,
} from '@/lib/catalog'
import { limits, MEDIA_MANAGEMENT_UNAVAILABLE, mediaManagementAvailable, useBlobStorage } from '@/lib/config'
import {
  catalogKeyFor,
  extensionOf,
  isAllowedVideoExtension,
  isValidBlobVideoPathname,
  parsePublicBlobUrl,
  validateRemoteVideoUrl,
  VIDEO_EXTENSIONS,
} from '@/lib/media-rules'
import { getPrimarySources } from '@/lib/primary-sources'
import { ProbeError, probeLocalFile } from '@/lib/probe'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: noStore })

const paramsSchema = z.object({
  // Optional: a movie without a TMDB id is registered as a custom J4 MOVIES title.
  movie: z
    .string()
    .regex(/^\d{0,12}$/, 'The TMDB id must be numeric')
    .optional(),
  type: z.enum(['movie', 'tv']).default('movie'),
  season: z.coerce.number().int().min(1).max(200).optional(),
  episode: z.coerce.number().int().min(1).max(5000).optional(),
  mode: z.enum(['upload', 'blob', 'link']).default('upload'),
  title: z.string().trim().min(1).max(180),
  year: z.coerce.number().int().min(1888).max(2200),
  rights: z.string().trim().min(1).max(500),
  rightsConfirmed: z.literal('true'),
  url: z.string().max(2048).optional(),
  filename: z.string().max(255).optional(),
  pathname: z.string().max(200).optional(),
})

type UploadParams = z.infer<typeof paramsSchema>

export async function POST(request: NextRequest) {
  if (!authorizeAdmin(request)) return fail('Admin authorisation is required.', 401)
  if (!canMutateWithSession(request)) return fail('Cross-origin admin requests are not allowed.', 403)
  if (!mediaManagementAvailable()) return fail(MEDIA_MANAGEMENT_UNAVAILABLE, 501)

  const limit = rateLimit(`admin-upload:${clientIp(request)}`, 20, 10 * 60_000)
  if (!limit.allowed) return fail('Too many admin uploads. Try again later.', 429)

  const parsed = parseQuery(paramsSchema, Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.ok) return fail(parsed.message, 400)

  const input = parsed.data
  const tmdbId = (input.movie ?? '').trim()

  // Admin uploads are the secondary source: they may only fill gaps the
  // configured primary catalogue does not already carry.
  let key: string | null = null
  let custom = false
  if (input.type === 'movie' && !tmdbId) {
    custom = true
  } else {
    key = catalogKeyFor(Number(tmdbId), input.type, input.season, input.episode)
    if (!key) return fail('TV uploads require the TMDB series id plus a valid season and episode number.', 400)
    const primary = await getPrimarySources().catch(() => ({}))
    if (Object.prototype.hasOwnProperty.call(primary, key)) {
      return fail(
        'This title is already served by the primary authorised source. Administrator uploads only add titles that are missing from the primary catalogue.',
        409,
      )
    }
  }

  if (input.mode === 'link') return registerLink(key, custom, input)
  if (input.mode === 'blob') return registerBlob(key, custom, input)
  return registerUpload(request, key, custom, input)
}

/**
 * Stores an administrator upload in the secondary catalog. Re-registering a
 * file for the same key keeps the description, poster and subtitle tracks that
 * were attached earlier; a custom movie is allocated a reserved catalogue id.
 */
async function saveSource(
  key: string | null,
  custom: boolean,
  source: CatalogSource,
): Promise<{ key: string; custom: boolean }> {
  if (custom || key === null) {
    const created = await upsertNextCustomSource((id) => ({
      ...source,
      meta: { ...source.meta, custom: true, addedAt: new Date().toISOString() },
    }))
    return { key: created.key, custom: true }
  }
  const existing = (await readCatalog())[key]
  const merged: CatalogSource = {
    ...source,
    ...(source.subtitles ? {} : existing?.subtitles ? { subtitles: existing.subtitles } : {}),
    ...(source.meta || existing?.meta
      ? {
          meta: {
            ...existing?.meta,
            ...source.meta,
            addedAt: existing?.meta?.addedAt ?? new Date().toISOString(),
          },
        }
      : {}),
  }
  await upsertSource(key, merged)
  return { key, custom: false }
}

async function registerBlob(key: string | null, custom: boolean, input: UploadParams) {
  if (!useBlobStorage()) return fail('Vercel Blob storage is not enabled on this server.', 400)
  const pathname = input.pathname ?? ''
  if (!isValidBlobVideoPathname(pathname)) {
    return fail(`Upload a ${VIDEO_EXTENSIONS.join(', ')} file through the admin form.`, 400)
  }

  let info: Awaited<ReturnType<typeof getBlobFile>>
  try {
    info = await getBlobFile(pathname)
  } catch (error) {
    console.error('[J4] Uploaded blob could not be inspected:', error instanceof Error ? error.message : error)
    return fail('The uploaded file could not be verified in storage.', 502)
  }
  if (!info || info.pathname !== pathname) return fail('The uploaded file was not found in storage.', 404)

  const url = parsePublicBlobUrl(info.url)
  if (!url || url.pathname !== `/${pathname}`) {
    return fail('The uploaded file location is not valid.', 502)
  }
  if (info.size <= 0) {
    await deleteBlobFile(pathname)
    return fail('The uploaded file is empty.', 400)
  }
  if (info.size > limits.maxUploadBytes()) {
    await deleteBlobFile(pathname)
    return fail('This file exceeds the configured upload limit.', 413)
  }
  const contentType = (info.contentType || '').toLowerCase()
  if (contentType && !contentType.startsWith('video/') && !contentType.startsWith('application/octet-stream')) {
    await deleteBlobFile(pathname)
    return fail('The uploaded file does not contain a video.', 415)
  }

  const source: CatalogSource = {
    title: input.title,
    year: input.year,
    rights: input.rights,
    src: url.toString(),
    blob: {
      pathname,
      url: url.toString(),
      bytes: info.size,
      ...(contentType.startsWith('video/') ? { contentType } : {}),
    },
  }
  let savedKey: string
  let isCustom: boolean
  try {
    const saved = await saveSource(key, custom, source)
    savedKey = saved.key
    isCustom = saved.custom
  } catch (error) {
    await deleteBlobFile(pathname)
    console.error('[J4] Blob source registration failed:', error instanceof Error ? error.message : error)
    return fail('Could not save the authorised source to the server catalog.', 500)
  }
  return NextResponse.json(
    { ok: true, content: savedKey, title: input.title, bytes: info.size, storage: 'blob', custom: isCustom },
    { headers: noStore },
  )
}

async function registerLink(key: string | null, custom: boolean, input: UploadParams) {
  const url = validateRemoteVideoUrl(input.url ?? '', allowedHosts())
  if (!url) {
    return fail(
      `Enter an HTTPS direct video URL (${VIDEO_EXTENSIONS.join(', ')}) on a host listed in DOWNLOAD_ALLOWED_HOSTS.`,
      400,
    )
  }
  try {
    const saved = await saveSource(key, custom, {
      title: input.title,
      year: input.year,
      rights: input.rights,
      src: url.toString(),
    })
    return NextResponse.json(
      { ok: true, content: saved.key, title: input.title, source: 'approved-direct-file', custom: saved.custom },
      { headers: noStore },
    )
  } catch (error) {
    console.error('[J4] Direct-file registration failed:', error instanceof Error ? error.message : error)
    return fail('Could not save the authorised source to the server catalog.', 500)
  }
}

async function registerUpload(request: NextRequest, key: string | null, custom: boolean, input: UploadParams) {
  if (useBlobStorage()) {
    return fail(
      'This deployment stores uploads in Vercel Blob. Upload through the admin form so the file goes directly to Blob storage.',
      400,
    )
  }
  const filename = (input.filename ?? '').split(/[\\/]/).pop() ?? ''
  const extension = extensionOf(filename)
  if (!filename || filename.length > 200 || !isAllowedVideoExtension(extension)) {
    return fail(`Upload a ${VIDEO_EXTENSIONS.join(', ')} file.`, 400)
  }

  const contentType = (request.headers.get('content-type') || '').toLowerCase()
  if (!contentType.startsWith('video/') && !contentType.startsWith('application/octet-stream')) {
    return fail('Send the raw video file as the request body.', 415)
  }
  if (!request.body) return fail('No video file was received.', 400)

  const maxBytes = limits.maxUploadBytes()
  const declared = Number(request.headers.get('content-length') || 0)
  if (Number.isFinite(declared) && declared > maxBytes) {
    return fail('This file exceeds the configured upload limit.', 413)
  }

  const root = mediaRoot()
  await mkdir(root, { recursive: true })
  const label = custom ? 'custom' : (key ?? 'title')
  const storedName = `${label}-${randomUUID()}${extension}`
  const finalPath = path.join(root, storedName)
  const tempPath = `${finalPath}.uploading`

  let received = 0
  const source = Readable.fromWeb(request.body as import('node:stream/web').ReadableStream)
  source.on('data', (chunk: Buffer) => {
    received += chunk.length
    if (received > maxBytes) source.destroy(new Error('UPLOAD_LIMIT'))
  })

  try {
    await pipeline(source, createWriteStream(tempPath, { flags: 'wx' }))
    if (received <= 0) throw new Error('EMPTY_UPLOAD')

    const probe = await probeLocalFile(tempPath)
    if (!probe.video) throw new Error('NOT_VIDEO')

    await rename(tempPath, finalPath)
    let savedKey: string
    let isCustom: boolean
    try {
      const saved = await saveSource(key, custom, {
        title: input.title,
        year: input.year,
        rights: input.rights,
        src: `/media/${storedName}`,
      })
      savedKey = saved.key
      isCustom = saved.custom
    } catch (error) {
      await rm(finalPath, { force: true }).catch(() => {})
      throw error
    }

    return NextResponse.json(
      {
        ok: true,
        content: savedKey,
        title: input.title,
        custom: isCustom,
        bytes: received,
        probe: {
          container: probe.container,
          duration: probe.duration,
          width: probe.video.width,
          height: probe.video.height,
          videoCodec: probe.video.codec,
        },
      },
      { headers: noStore },
    )
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {})
    const message = error instanceof Error ? error.message : ''
    if (message === 'UPLOAD_LIMIT') return fail('This file exceeds the configured upload limit.', 413)
    if (message === 'EMPTY_UPLOAD') return fail('The uploaded file is empty.', 400)
    if (message === 'NOT_VIDEO') return fail('The uploaded file does not contain a playable video stream.', 415)
    if (error instanceof ProbeError) {
      return fail(
        error.code === 'ffprobe-missing'
          ? 'FFprobe is not available on this server, so uploads cannot be verified.'
          : 'The uploaded file could not be inspected.',
        422,
      )
    }
    console.error('[J4] Admin upload failed:', error)
    return fail('Upload failed. Check that the server disk is writable and has enough space.', 500)
  }
}
