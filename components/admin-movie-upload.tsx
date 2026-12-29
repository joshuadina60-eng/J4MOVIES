'use client'
import { useState } from 'react'

export function AdminMovieUpload() {
  const [token, setToken] = useState('')
  const [id, setId] = useState('')
  const [title, setTitle] = useState('')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [rights, setRights] = useState('I own this movie file or have permission to distribute it.')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function upload(event: React.FormEvent) {
    event.preventDefault()
    if (!file || !token || !id || !title || !rights) return
    setBusy(true); setMessage('Uploading directly to your J4 MOVIES server…'); setError(false)
    const query = new URLSearchParams({ movie: id, title, year, rights, filename: file.name })
    try {
      const response = await fetch(`/api/admin/upload?${query}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type || 'application/octet-stream' }, body: file })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `Upload failed (${response.status}).`)
      setMessage(`Uploaded ${data.title} successfully (${(data.bytes / 1048576).toFixed(1)} MB). Download endpoint is ready: ${data.download}`)
      setFile(null)
    } catch (e) { setError(true); setMessage(e instanceof Error ? e.message : 'Upload failed.') }
    finally { setBusy(false) }
  }

  const field = 'mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
  return <form onSubmit={upload} className="mt-8 space-y-5 rounded-2xl border border-border p-5">
    <div><label className="text-sm font-medium">Admin upload token</label><input className={field} type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} required placeholder="Your J4_ADMIN_UPLOAD_TOKEN" /></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="text-sm font-medium">Movie ID (numeric)</label><input className={field} value={id} onChange={e => setId(e.target.value)} required inputMode="numeric" placeholder="e.g. 12345" /></div>
      <div><label className="text-sm font-medium">Release year</label><input className={field} type="number" min="1888" max="2200" value={year} onChange={e => setYear(e.target.value)} required /></div>
    </div>
    <div><label className="text-sm font-medium">Movie title</label><input className={field} value={title} onChange={e => setTitle(e.target.value)} required /></div>
    <div><label className="text-sm font-medium">Rights / permission</label><input className={field} value={rights} onChange={e => setRights(e.target.value)} required maxLength={500} /></div>
    <div><label className="text-sm font-medium">Movie file (MP4, M4V, WebM, MOV)</label><input className={field} type="file" accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime" onChange={e => setFile(e.target.files?.[0] || null)} required /></div>
    {file && <p className="text-xs text-muted-foreground">{file.name} · {(file.size / 1048576).toFixed(1)} MB</p>}
    <button className="pill pill-solid" type="submit" disabled={busy || !file}>{busy ? 'Uploading…' : 'Upload movie to server'}</button>
    {message && <p role={error ? 'alert' : 'status'} className={`break-words text-sm ${error ? 'text-destructive' : 'text-muted-foreground'}`}>{message}</p>}
  </form>
}
