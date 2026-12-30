import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { getSource } from '@/lib/catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
const safeName = (title: string, year: number, src: string) => `${title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim() || 'J4 MOVIES'} (${year})${path.extname(new URL(src, 'https://local.invalid').pathname).toLowerCase() || '.mp4'}`

export async function GET(request: NextRequest) {
  const id = Number(request.nextUrl.searchParams.get('id') || request.nextUrl.searchParams.get('movie'))
  const type = request.nextUrl.searchParams.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(request.nextUrl.searchParams.get('season'))
  const episode = Number(request.nextUrl.searchParams.get('episode'))
  if (!Number.isSafeInteger(id) || id <= 0) return fail('Invalid movie ID.', 400)
  const source = await getSource(id, type, season, episode)
  if (!source) return fail('This title or episode has no authorised direct video file configured on J4 MOVIES.', 404)
  if (!request.nextUrl.searchParams.has('file')) return NextResponse.json({ title: source.title, year: source.year, filename: safeName(source.title, source.year, source.src) }, { headers: { 'Cache-Control': 'no-store' } })
  return fail('Downloads must be prepared through the watermarked download process.', 409)
}
