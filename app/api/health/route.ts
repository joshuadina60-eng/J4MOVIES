import { spawn } from 'node:child_process'
import { access, constants, mkdir } from 'node:fs/promises'
import { NextResponse } from 'next/server'
import { isAdminConfigured, isAdminTokenStrong, MIN_ADMIN_TOKEN_LENGTH, RECOMMENDED_ADMIN_TOKEN_LENGTH } from '@/lib/admin-auth'
import { catalogPath, mediaRoot } from '@/lib/catalog'
import { isServerless, mediaManagementAvailable } from '@/lib/config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function binaryAvailable(binary: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(binary, ['-version'], { stdio: 'ignore' })
    const timer = setTimeout(() => {
      proc.kill('SIGKILL')
      resolve(false)
    }, 4000)
    proc.on('error', () => {
      clearTimeout(timer)
      resolve(false)
    })
    proc.on('close', (code) => {
      clearTimeout(timer)
      resolve(code === 0)
    })
  })
}

async function canWriteMediaDir(serverless: boolean): Promise<boolean> {
  if (serverless) return false
  try {
    await mkdir(mediaRoot(), { recursive: true })
    await access(mediaRoot(), constants.W_OK)
    return true
  } catch {
    return false
  }
}

/** Always answers 200 so platform health checks do not restart a degraded but running service. */
export async function GET() {
  const serverless = isServerless()
  const [mediaDirectoryWritable, ffmpegAvailable, ffprobeAvailable, catalogReadable] = await Promise.all([
    canWriteMediaDir(serverless),
    binaryAvailable('ffmpeg'),
    binaryAvailable('ffprobe'),
    access(catalogPath(), constants.R_OK).then(() => true, () => false),
  ])

  const checks = {
    tmdbConfigured: Boolean(process.env.TMDB_READ_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim()),
    adminTokenConfigured: isAdminConfigured(),
    adminTokenMinLength: MIN_ADMIN_TOKEN_LENGTH,
    adminTokenRecommendedLength: RECOMMENDED_ADMIN_TOKEN_LENGTH,
    adminTokenStrong: isAdminTokenStrong(),
    mediaManagementAvailable: mediaManagementAvailable(),
    mediaDirectoryWritable,
    catalogReadable,
    ffmpegAvailable,
    ffprobeAvailable,
  }

  const catalogueReady = checks.tmdbConfigured
  const libraryReady = serverless || (checks.mediaManagementAvailable && mediaDirectoryWritable && ffmpegAvailable && ffprobeAvailable)

  return NextResponse.json(
    {
      status: catalogueReady && libraryReady ? 'ok' : 'degraded',
      runtime: serverless ? 'serverless' : 'node',
      checks,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
