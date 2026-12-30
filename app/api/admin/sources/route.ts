import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { authorizeAdmin, canMutateWithSession } from '@/lib/admin-guard'
import { clientIp } from '@/lib/api'
import { listSources, removeSource } from '@/lib/catalog'
import { MEDIA_MANAGEMENT_UNAVAILABLE, mediaManagementAvailable } from '@/lib/config'
import { isValidCatalogKey } from '@/lib/media-rules'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: noStore })

export async function GET(request: NextRequest) {
  if (!authorizeAdmin(request)) return fail('Admin authorisation is required.', 401)
  try {
    const sources = await listSources()
    return NextResponse.json({ data: sources, mediaManagement: mediaManagementAvailable() }, { headers: noStore })
  } catch (error) {
    console.error('[J4] Could not list media sources:', error instanceof Error ? error.message : error)
    return fail('The media catalog could not be read.', 500)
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

  try {
    const result = await removeSource(key)
    if (!result.removed) return fail('No registered source matches that key.', 404)
    return NextResponse.json({ ok: true, ...result }, { headers: noStore })
  } catch (error) {
    console.error('[J4] Could not remove media source:', error instanceof Error ? error.message : error)
    return fail('The source could not be removed from the catalog.', 500)
  }
}
