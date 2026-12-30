import { realpath, stat } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { getSource, inputFor } from '@/lib/catalog'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const run = promisify(execFile)
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams
  const id = Number(p.get('id'))
  const type = p.get('type') === 'tv' ? 'tv' : 'movie'
  const season = Number(p.get('season')), episode = Number(p.get('episode'))
  if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid content ID.' }, { status: 400 })
  const source = await getSource(id, type, season, episode)
  if (!source) return NextResponse.json({ available: false, error: 'No authorised downloadable file is configured for this title or episode.' }, { status: 404 })
  let metadata: Record<string, unknown> = { container: path.extname(new URL(source.src, 'https://local.invalid').pathname).slice(1).toUpperCase() || 'Unknown' }
  if (source.src.startsWith('/media/')) {
    try {
      const candidate = inputFor(source.src)
      const [file, root] = await Promise.all([realpath(candidate), realpath(process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public/media'))])
      if (!file.startsWith(root + path.sep)) throw new Error('invalid-path')
      const info = await stat(file)
      if (!info.isFile()) throw new Error('not-file')
      const { stdout } = await run('ffprobe', ['-v','error','-show_entries','format=duration,format_name,size:stream=codec_type,codec_name,width,height:channels:stream_tags=language,title','-of','json',file], { timeout: 20000, maxBuffer: 2_000_000 })
      const probe = JSON.parse(stdout)
      metadata = { ...metadata, size: info.size, duration: Number(probe.format?.duration) || null, container: probe.format?.format_name || metadata.container, video: probe.streams?.find((x: any) => x.codec_type === 'video') || null, audio: (probe.streams || []).filter((x: any) => x.codec_type === 'audio'), subtitles: (probe.streams || []).filter((x: any) => x.codec_type === 'subtitle') }
    } catch { return NextResponse.json({ available: false, error: 'The authorised source file is missing or FFprobe could not inspect it.' }, { status: 422 }) }
  }
  return NextResponse.json({ available: true, title: source.title, year: source.year, metadata, processing: 'FFmpeg prepares a verified MP4; watermarking follows J4_DOWNLOAD_WATERMARK.' }, { headers: { 'Cache-Control': 'no-store' } })
}
