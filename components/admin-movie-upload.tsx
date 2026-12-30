'use client'
import { useState } from 'react'

const MAX_UPLOAD_BYTES = 800_000_000

export function AdminMovieUpload() {
  const [token, setToken] = useState('')
  const [id, setId] = useState('')
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie')
  const [season, setSeason] = useState('1')
  const [episode, setEpisode] = useState('1')
  const [title, setTitle] = useState('')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [rights, setRights] = useState('I own this movie file or have permission to distribute it.')
  const [file, setFile] = useState<File | null>(null)
  const [sourceUrl, setSourceUrl] = useState('')
  const [rightsConfirmed, setRightsConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function upload(event: React.FormEvent) {
    event.preventDefault()
    if ((!file && !sourceUrl.trim()) || !token || !id || !title || !rights || !rightsConfirmed) return
    if (file && file.size > MAX_UPLOAD_BYTES) {
      setError(true)
      setMessage('Choose a movie file smaller than 800 MB.')
      return
    }
    setBusy(true); setMessage(sourceUrl.trim() ? 'Registering approved direct video file…' : 'Uploading directly to your J4 MOVIES server…'); setError(false)
    const query = new URLSearchParams({ movie: id, type: mediaType, season, episode, title, year, rights, rightsConfirmed: 'true' })
    try {
      if (sourceUrl.trim()) {
        query.set('mode', 'link'); query.set('url', sourceUrl.trim())
      } else if (file) {
        query.set('filename', file.name)
      }
      const response = await fetch(`/api/admin/upload?${query}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, ...(sourceUrl.trim() ? {} : { 'Content-Type': file?.type || 'application/octet-stream' }) }, body: sourceUrl.trim() ? undefined : file })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `Upload failed (${response.status}).`)
      setMessage(sourceUrl.trim() ? `Registered authorised source for ${data.title}.` : `Uploaded ${data.title} (${(data.bytes / 1048576).toFixed(1)} MB).`)
      setFile(null); setSourceUrl('')
    } catch (e) { setError(true); setMessage(e instanceof Error ? e.message : 'Upload failed.') }
    finally { setBusy(false) }
  }

  const field = 'mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
  return <form onSubmit={upload} className="mt-8 space-y-5 rounded-2xl border border-border p-5">
    <div><label className="text-sm font-medium">Admin access token</label><input className={field} type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} required /></div>
    <div><label className="text-sm font-medium">Content type</label><select className={field} value={mediaType} onChange={e => setMediaType(e.target.value as 'movie' | 'tv')}><option value="movie">Movie</option><option value="tv">TV episode</option></select></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="text-sm font-medium">TMDB {mediaType === 'tv' ? 'Series' : 'Movie'} ID</label><input className={field} value={id} onChange={e => setId(e.target.value)} required inputMode="numeric" /></div>
      <div><label className="text-sm font-medium">Release year</label><input className={field} type="number" min="1888" max="2200" value={year} onChange={e => setYear(e.target.value)} required /></div>
    </div>
    {mediaType === 'tv' && <div className="grid grid-cols-2 gap-4"><div><label className="text-sm font-medium">Season number</label><input className={field} type="number" min="1" value={season} onChange={e => setSeason(e.target.value)} required /></div><div><label className="text-sm font-medium">Episode number</label><input className={field} type="number" min="1" value={episode} onChange={e => setEpisode(e.target.value)} required /></div></div>}
    <div><label className="text-sm font-medium">{mediaType === 'tv' ? 'Episode title' : 'Movie title'}</label><input className={field} value={title} onChange={e => setTitle(e.target.value)} required /></div>
    <div><label className="text-sm font-medium">Rights / permission details</label><input className={field} value={rights} onChange={e => setRights(e.target.value)} required maxLength={500} /></div>
    <label className="flex items-start gap-3 text-sm text-white/75"><input type="checkbox" checked={rightsConfirmed} onChange={e => setRightsConfirmed(e.target.checked)} className="mt-1 accent-white" required /><span>I confirm I own this video or have permission to host, watermark and distribute it.</span></label>
    <div className="rounded-xl border border-white/10 p-4"><label className="text-sm font-medium">Paste an approved direct video-file URL (optional)</label><input className={field} type="url" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} placeholder="https://approved-host.example/video.mp4" /><p className="mt-2 text-xs text-muted-foreground">Only HTTPS direct MP4/M4V/WebM/MOV files from hosts configured in DOWNLOAD_ALLOWED_HOSTS are accepted. Redirects are not followed; the server enforces the configured size limit.</p></div>
    <div><label className="text-sm font-medium">Or upload a movie file (MP4, M4V, WebM, MOV)</label><input className={field} type="file" accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime" onChange={e => { setFile(e.target.files?.[0] || null); if (e.target.files?.[0]) setSourceUrl('') }} /></div>
    {file && <p className="text-xs text-muted-foreground">{file.name} · {(file.size / 1048576).toFixed(1)} MB</p>}
    <button className="pill pill-solid" type="submit" disabled={busy || (!file && !sourceUrl.trim()) || !rightsConfirmed || (!!file && file.size > MAX_UPLOAD_BYTES)}>{busy ? 'Processing…' : sourceUrl.trim() ? 'Register direct file' : 'Upload movie'}</button>
    {message && <p role={error ? 'alert' : 'status'} className={`break-words text-sm ${error ? 'text-destructive' : 'text-muted-foreground'}`}>{message}</p>}
  </form>
}
