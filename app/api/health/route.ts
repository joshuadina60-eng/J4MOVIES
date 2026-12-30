import { spawn } from 'node:child_process'
import { access, constants, mkdir } from 'node:fs/promises'
import { NextResponse } from 'next/server'
import { isAdminConfigured, isAdminTokenStrong, MIN_ADMIN_TOKEN_LENGTH, RECOMMENDED_ADMIN_TOKEN_LENGTH } from '@/lib/admin-auth'
import { mediaRoot, readCatalog } from '@/lib/catalog'
import {
  blobStorageConfigured,
  downloadProcessingAvailable,
  isServerless,
  mediaBackend,
  mediaManagementAvailable,
  useBlobStorage,
} from '@/lib/config'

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
  const usesBlob = useBlobStorage()
  const [mediaDirectoryWritable, ffmpegAvailable, ffprobeAvailable, catalogReadable] = await Promise.all([
    canWriteMediaDir(serverless),
    binaryAvailable('ffmpeg'),
    binaryAvailable('ffprobe'),
    readCatalog().then(() => true, () => false),
  ])

  const checks = {
    tmdbConfigured: Boolean(process.env.TMDB_READ_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim()),
    adminTokenConfigured: isAdminConfigured(),
    adminTokenMinLength: MIN_ADMIN_TOKEN_LENGTH,
    adminTokenRecommendedLength: RECOMMENDED_ADMIN_TOKEN_LENGTH,
    adminTokenStrong: isAdminTokenStrong(),
    mediaBackend: mediaBackend(),
    blobStorageConfigured: blobStorageConfigured(),
    mediaManagementAvailable: mediaManagementAvailable(),
    downloadProcessingAvailable: downloadProcessingAvailable(),
    mediaDirectoryWritable,
    catalogReadable,
    ffmpegAvailable,
    ffprobeAvailable,
  }

  const catalogueReady = checks.tmdbConfigured
  const diskReady = usesBlob || checks.mediaDirectoryWritable
  const libraryReady = serverless || (checks.mediaManagementAvailable && diskReady && ffmpegAvailable && ffprobeAvailable)

  return NextResponse.json(
    {
      status: catalogueReady && libraryReady ? 'ok' : 'degraded',
      runtime: serverless ? 'serverless' : 'node',
      checks,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
