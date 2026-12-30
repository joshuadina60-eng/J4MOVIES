import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { authorizeAdmin, canMutateWithSession } from '@/lib/admin-guard'
import { clientIp } from '@/lib/api'
import { limits, useBlobStorage } from '@/lib/config'
import { isValidBlobPosterPathname, isValidBlobVideoPathname } from '@/lib/media-rules'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: noStore })

const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-m4v',
  'application/octet-stream',
]

const ALLOWED_POSTER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const MAX_POSTER_BYTES = 5 * 1024 * 1024

/**
 * Issues short-lived client tokens so the browser can upload large videos and
 * poster images straight to Vercel Blob, avoiding the serverless request-body
 * limit. Only an authenticated admin can obtain a token, and each token is
 * locked to one pathname, type and size. Video registration happens afterwards
 * in POST /api/admin/upload?mode=blob, which re-verifies the stored file.
 */
export async function POST(request: NextRequest) {
  if (!authorizeAdmin(request)) return fail('Admin authorisation is required.', 401)
  if (!canMutateWithSession(request)) return fail('Cross-origin admin requests are not allowed.', 403)
  if (!useBlobStorage()) return fail('Blob uploads are not enabled on this server.', 400)

  const limit = rateLimit(`admin-blob-token:${clientIp(request)}`, 60, 10 * 60_000)
  if (!limit.allowed) return fail('Too many upload requests. Try again later.', 429)

  let body: HandleUploadBody
  try {
    body = (await request.json()) as HandleUploadBody
  } catch {
    return fail('Invalid upload request.', 400)
  }
  if (body?.type !== 'blob.generate-client-token') {
    return fail('Unsupported upload event.', 400)
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (isValidBlobPosterPathname(pathname)) {
          return {
            allowedContentTypes: ALLOWED_POSTER_TYPES,
            maximumSizeInBytes: MAX_POSTER_BYTES,
            addRandomSuffix: false,
            allowOverwrite: false,
            cacheControlMaxAge: 86_400,
          }
        }
        if (!isValidBlobVideoPathname(pathname)) {
          throw new Error('Uploads must be video files or poster images stored under the J4 media path.')
        }
        return {
          allowedContentTypes: ALLOWED_VIDEO_TYPES,
          maximumSizeInBytes: limits.maxUploadBytes(),
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: 86_400,
        }
      },
    })
    return NextResponse.json(result, { headers: noStore })
  } catch (error) {
    console.error('[J4] Upload authorisation rejected:', error instanceof Error ? error.message : error)
    return fail(error instanceof Error ? error.message : 'The upload could not be authorised.', 400)
  }
}
