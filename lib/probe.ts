import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export type MediaProbe = {
  container: string
  duration: number | null
  size: number
  video: { codec: string; width: number; height: number } | null
  audio: string[]
  subtitles: number
}

export class ProbeError extends Error {
  readonly code: 'ffprobe-missing' | 'unreadable'

  constructor(code: 'ffprobe-missing' | 'unreadable', message: string) {
    super(message)
    this.name = 'ProbeError'
    this.code = code
  }
}

type FfprobeStream = {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  disposition?: { attached_pic?: number }
}

type FfprobeOutput = {
  format?: { format_name?: string; duration?: string }
  streams?: FfprobeStream[]
}

/** Inspects a local media file with FFprobe. Throws ProbeError for the caller to map. */
export async function probeLocalFile(file: string): Promise<MediaProbe> {
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) throw new ProbeError('unreadable', 'The media file is missing.')

  let stdout: string
  try {
    const result = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
      { timeout: 30_000, maxBuffer: 4_000_000 },
    )
    stdout = String(result.stdout)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new ProbeError('ffprobe-missing', 'FFprobe is not installed on this server.')
    }
    throw new ProbeError('unreadable', 'FFprobe could not read the media file.')
  }

  let parsed: FfprobeOutput
  try {
    parsed = JSON.parse(stdout) as FfprobeOutput
  } catch {
    throw new ProbeError('unreadable', 'FFprobe returned invalid output.')
  }

  const streams = parsed.streams ?? []
  const videoStream = streams.find(
    (stream) => stream.codec_type === 'video' && stream.disposition?.attached_pic !== 1,
  )
  const duration = Number(parsed.format?.duration)

  return {
    container: parsed.format?.format_name ?? 'unknown',
    duration: Number.isFinite(duration) && duration > 0 ? duration : null,
    size: info.size,
    video: videoStream
      ? {
          codec: videoStream.codec_name ?? 'unknown',
          width: Number(videoStream.width) || 0,
          height: Number(videoStream.height) || 0,
        }
      : null,
    audio: streams.filter((stream) => stream.codec_type === 'audio').map((stream) => stream.codec_name ?? 'unknown'),
    subtitles: streams.filter((stream) => stream.codec_type === 'subtitle').length,
  }
}
