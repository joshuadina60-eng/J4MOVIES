import { readFile } from 'node:fs/promises'
import path from 'node:path'

/** Only explicitly rights-cleared direct video files may be downloaded. */
export type Source = { title: string; year: number; src: string; rights: string; subtitles?: { label: string; lang: string; src: string }[] }
const VIDEO_EXTENSIONS = new Set(['.mp4', '.m4v', '.webm', '.mov'])

export async function getSource(id: number): Promise<Source | null> {
  try {
    const all = JSON.parse(await readFile(path.join(process.cwd(), 'content/catalog.json'), 'utf8')) as Record<string, Source>
    const s = all[String(id)]
    if (!s || typeof s.title !== 'string' || !s.title.trim() || !Number.isInteger(s.year) || !s.rights?.trim() || typeof s.src !== 'string') return null
    if (s.src.startsWith('/media/')) {
      const relative = s.src.slice('/media/'.length)
      if (!relative || relative.split('/').some(part => !part || part === '.' || part === '..') || !VIDEO_EXTENSIONS.has(path.extname(relative).toLowerCase())) return null
      return s
    }
    let url: URL
    try { url = new URL(s.src) } catch { return null }
    const allowed = (process.env.DOWNLOAD_ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean)
    if (url.protocol !== 'https:' || url.username || url.password || !allowed.includes(url.hostname.toLowerCase()) || !VIDEO_EXTENSIONS.has(path.extname(url.pathname).toLowerCase())) return null
    return s
  } catch {
    return null
  }
}

/** Resolve a configured /media path and ensure it remains inside public/media. */
export const inputFor = (src: string) => {
  const root = path.resolve(process.cwd(), 'public/media')
  const file = path.resolve(root, src.slice('/media/'.length))
  if (!file.startsWith(root + path.sep)) throw new Error('Invalid local media path')
  return file
}
