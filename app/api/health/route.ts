import { access, constants, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const run = promisify(execFile)

export async function GET() {
  const mediaDir = process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public', 'media')
  const catalogPath = process.env.J4_CATALOG_PATH || path.join(process.cwd(), 'content', 'catalog.json')
  const checks: Record<string, boolean> = {
    tmdbConfigured: Boolean(process.env.TMDB_READ_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim()),
    adminTokenConfigured: Boolean(process.env.J4_ADMIN_UPLOAD_TOKEN?.trim()),
    mediaDirectoryWritable: false,
    catalogReadable: false,
    ffmpegAvailable: false,
    ffprobeAvailable: false,
  }
  try { await mkdir(mediaDir, { recursive: true }); await access(mediaDir, constants.W_OK); checks.mediaDirectoryWritable = true } catch { /* not provisioned yet */ }
  try { await access(catalogPath, constants.R_OK); checks.catalogReadable = true } catch { /* deployment may create it on first admin action */ }
  try { await run('ffmpeg', ['-version'], { timeout: 5000 }); checks.ffmpegAvailable = true } catch { /* unavailable */ }
  try { await run('ffprobe', ['-version'], { timeout: 5000 }); checks.ffprobeAvailable = true } catch { /* unavailable */ }
  const ready = checks.tmdbConfigured && checks.adminTokenConfigured && checks.mediaDirectoryWritable && checks.ffmpegAvailable && checks.ffprobeAvailable
  return NextResponse.json({ status: ready ? 'ready-for-configuration-check' : 'configuration-required', checks }, { status: ready ? 200 : 503, headers: { 'Cache-Control': 'no-store' } })
}
