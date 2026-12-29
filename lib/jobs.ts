import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { inputFor, type Source } from './catalog'

export type Job = { id: string; status: 'processing' | 'ready' | 'failed' | 'cancelled'; percent: number; size?: number; error?: string; name: string; file: string; proc?: ChildProcess }
const store = globalThis as unknown as { j4jobs?: Map<string, Job> }
export const jobs = (store.j4jobs ??= new Map<string, Job>())
const TTL = 2 * 60 * 60 * 1000

export async function remove(job: Job) {
  job.proc?.kill('SIGKILL')
  await rm(job.file, { force: true })
}

export async function createJob(source: Source): Promise<Job | null> {
  if ([...jobs.values()].filter(j => j.status === 'processing').length >= Number(process.env.MAX_JOBS || 1)) return null
  const id = randomUUID()
  const name = `${source.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'J4 MOVIES'} (${source.year}).mp4`
  const job: Job = { id, status: 'processing', percent: 0, name, file: path.join(tmpdir(), `j4-${id}.mp4`) }
  jobs.set(id, job)
  const fail = (message: string) => { if (job.status === 'processing') { job.status = 'failed'; job.error = message; void rm(job.file, { force: true }) } }
  try {
    const input = inputFor(source.src)
    const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width:format=duration', '-of', 'json', input], { timeout: 30000 })
    const info = JSON.parse(stdout)
    const width = Number(info.streams?.[0]?.width), duration = Number(info.format?.duration)
    if (!width || !duration) throw new Error('unreadable')
    const mark = Math.round(width * 0.12)
    const proc = spawn('ffmpeg', ['-v', 'error', '-y', '-i', input, '-i', path.join(process.cwd(), 'public/watermark.png'),
      '-filter_complex', `[1:v]scale=${mark}:-1,format=rgba,colorchannelmixer=aa=0.65[wm];[0:v:0][wm]overlay=W-w-W*0.025:H*0.035,format=yuv420p[v]`,
      '-map', '[v]', '-map', '0:a?', '-map', '0:s?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-c:a', 'copy', '-c:s', 'mov_text', '-movflags', '+faststart', '-progress', 'pipe:1', job.file])
    job.proc = proc
    proc.stdout.on('data', d => {
      const t = [...String(d).matchAll(/out_time_us=(\d+)/g)].pop()
      if (t) job.percent = Math.min(99, Math.round(Number(t[1]) / 1e6 / duration * 100))
    })
    proc.stderr.on('data', d => console.error('ffmpeg:', String(d)))
    proc.on('error', () => fail('This download cannot be prepared right now.'))
    proc.on('close', async code => {
      if (code !== 0 || job.status !== 'processing') return fail('The video could not be processed. The source may be unreachable or in an unsupported format.')
      job.size = (await stat(job.file)).size; job.percent = 100; job.status = 'ready'
      setTimeout(() => { jobs.delete(id); void rm(job.file, { force: true }) }, TTL).unref()
    })
  } catch { fail('The source video could not be read.') }
  return job
}
