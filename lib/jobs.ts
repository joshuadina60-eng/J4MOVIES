import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { rm, stat, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { pipeline } from 'node:stream/promises'
import { Readable, Transform } from 'node:stream'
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
  void prepareJob(job, source)
  return job
}

async function prepareJob(job: Job, source: Source) {
  const { id } = job
  const fail = (message: string) => { if (job.status === 'processing') { job.status = 'failed'; job.error = message; void rm(job.file, { force: true }) } }
  let temporaryInput: string | null = null
  try {
    let input: string
    if (source.src.startsWith('/media/')) {
      const candidate = inputFor(source.src)
      const [resolved, root] = await Promise.all([realpath(candidate), realpath(process.env.J4_MEDIA_DIR || path.join(process.cwd(), 'public/media'))])
      if (!resolved.startsWith(root + path.sep)) throw new Error('invalid-path')
      input = resolved
    } else {
      temporaryInput = path.join(tmpdir(), `j4-input-${id}${path.extname(new URL(source.src).pathname).toLowerCase() || '.mp4'}`)
      const upstream = await fetch(source.src, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(600_000) })
      if (!upstream.ok || !upstream.body) throw new Error('unreadable')
      const type = upstream.headers.get('content-type') || ''
      if (type.includes('text/html') || type.includes('application/json')) throw new Error('unreadable')
      const maxBytes = Number(process.env.J4_MAX_UPLOAD_BYTES || 800_000_000)
      const declaredSize = Number(upstream.headers.get('content-length') || 0)
      if (declaredSize > maxBytes) throw new Error('oversize')
      let received = 0
      const enforceLimit = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length
          if (received > maxBytes) callback(new Error('oversize'))
          else callback(null, chunk)
        },
      })
      await pipeline(Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream), enforceLimit, createWriteStream(temporaryInput, { flags: 'wx' }))
      input = temporaryInput
    }
    const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width:format=duration', '-of', 'json', input], { timeout: 30000 })
    const info = JSON.parse(stdout)
    const width = Number(info.streams?.[0]?.width), duration = Number(info.format?.duration)
    if (!width || !duration) throw new Error('unreadable')
    const watermark = process.env.J4_DOWNLOAD_WATERMARK !== '0'
    const args = watermark
      ? ['-v','error','-y','-i',input,'-i',path.join(process.cwd(),'public/watermark.png'),'-filter_complex',`[1:v]scale=${Math.max(1,Math.round(width*0.12))}:-1,format=rgba,colorchannelmixer=aa=0.65[wm];[0:v:0][wm]overlay=W-w-W*0.025:H*0.035,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p[v]`,'-map','[v]','-map','0:a?','-map','0:s?','-c:v','libx264','-preset','veryfast','-crf','18','-c:a','aac','-b:a','192k','-c:s','mov_text','-movflags','+faststart','-progress','pipe:1',job.file]
      : ['-v','error','-y','-i',input,'-map','0:v?','-map','0:a?','-map','0:s?','-c','copy','-c:s','mov_text','-movflags','+faststart','-progress','pipe:1',job.file]
    const proc = spawn('ffmpeg', args)
    job.proc = proc
    proc.stdout.on('data', d => {
      const t = [...String(d).matchAll(/out_time_us=(\d+)/g)].pop()
      if (t) job.percent = Math.min(99, Math.round(Number(t[1]) / 1e6 / duration * 100))
    })
    proc.stderr.on('data', d => console.error('ffmpeg:', String(d)))
    proc.on('error', error => {
      console.error('J4 watermark processing could not start:', error)
      fail('Watermark processing is unavailable right now.')
    })
    proc.on('close', async code => {
      if (temporaryInput) await rm(temporaryInput, { force: true }).catch(() => {})
      if (code !== 0 || job.status !== 'processing') return fail('The video could not be processed. The source may be unreachable or in an unsupported format.')
      try {
        const outputInfo = await promisify(execFile)('ffprobe', ['-v','error','-show_entries','format=duration:stream=codec_type','-of','json',job.file], { timeout: 30000 })
        const parsed = JSON.parse(outputInfo.stdout)
        if (!(Number(parsed.format?.duration) > 0) || !parsed.streams?.some((stream: { codec_type: string }) => stream.codec_type === 'video')) throw new Error('invalid-output')
        job.size = (await stat(job.file)).size
        if (!job.size) throw new Error('empty-output')
        job.percent = 100
        job.status = 'ready'
        setTimeout(() => { jobs.delete(id); void rm(job.file, { force: true }) }, TTL).unref()
      } catch (error) {
        console.error('J4 watermarked file is unavailable:', error)
        fail('The watermarked download could not be saved.')
      }
    })
  } catch (error) {
    if (temporaryInput) await rm(temporaryInput, { force: true }).catch(() => {})
    if ((error as Error).message === 'oversize') fail('This movie exceeds the configured download size limit.')
    else {
      console.error('J4 watermark job setup failed:', error)
      fail('The authorised movie file could not be prepared.')
    }
  }
}
