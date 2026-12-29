'use client'
import { useEffect, useState } from 'react'

type Entry = { name: string; date: string; result: string }
type SavePickerWindow = Window & { showSaveFilePicker?: (options: unknown) => Promise<{ createWritable: () => Promise<FileSystemWritableFileStream> }> }
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`

export function DownloadPanel({ movie }: { movie?: number }) {
  const [info, setInfo] = useState<{ title: string; year: number; filename?: string } | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [percent, setPercent] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState<Entry[]>([])

  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem('j4-downloads') || '[]')) } catch { setHistory([]) }
    if (!movie) { setInfo(null); setError('Select a movie first.'); return }
    let active = true
    setInfo(null); setError(''); setStatus('Checking authorised download…')
    fetch(`/api/download?movie=${encodeURIComponent(movie)}`, { cache: 'no-store' }).then(async r => {
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'This movie is not available to download.')
      if (active) { setInfo(d); setStatus('Ready to download.') }
    }).catch(e => { if (active) setError(e.message || 'Could not reach the server.') })
    return () => { active = false }
  }, [movie])

  function record(name: string, result: string) {
    setHistory(old => {
      const next = [{ name, result, date: new Date().toLocaleString() }, ...old].slice(0, 20)
      try { localStorage.setItem('j4-downloads', JSON.stringify(next)) } catch {}
      return next
    })
  }

  async function start() {
    if (!info || !movie || busy) return
    const name = info.filename || `${info.title} (${info.year}).mp4`
    const url = `/api/download?movie=${encodeURIComponent(movie)}&file=1`
    setBusy(true); setError(''); setPercent(null); setStatus('Starting download…')
    let writer: FileSystemWritableFileStream | undefined
    try {
      const picker = (window as SavePickerWindow).showSaveFilePicker
      // Android and browsers without the File System Access API should use the
      // browser's native download manager; do not fetch the same large file twice.
      if (!picker) {
        const a = document.createElement('a')
        a.href = url; a.download = name; a.rel = 'noopener'
        document.body.appendChild(a); a.click(); a.remove()
        setStatus('Download handed to your browser. Check its Downloads notification for progress.')
        record(name, 'Handed to browser')
        return
      }
      const handle = await picker({ suggestedName: name, types: [{ description: 'Video file', accept: { 'video/mp4': ['.mp4', '.m4v'], 'video/webm': ['.webm'], 'video/quicktime': ['.mov'] } }] })
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'The movie server could not start the download.')
      }
      const total = Number(response.headers.get('content-length') || 0)
      writer = await handle.createWritable()
      const reader = response.body.getReader()
      let received = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        await writer.write(value); received += value.byteLength
        if (total > 0) setPercent(Math.min(99, Math.round(received / total * 100)))
        setStatus(total > 0 ? `Downloading ${mb(received)} of ${mb(total)}` : `Downloading ${mb(received)}`)
      }
      await writer.close(); writer = undefined
      setPercent(100); setStatus(`Download complete: ${name}`); record(name, 'Completed')
    } catch (e: any) {
      await writer?.abort().catch(() => {})
      if (e?.name === 'AbortError') setStatus('Download cancelled.')
      else { setStatus(''); setError(e?.message || 'Download failed.'); record(name, 'Failed') }
      setPercent(null)
    } finally { setBusy(false) }
  }

  return (
    <section className="mt-8 space-y-4">
      {info && <><h2 className="font-serif text-xl">{info.title} ({info.year})</h2>
        <button className="pill pill-solid" onClick={start} disabled={busy}>{busy ? 'Downloading…' : error ? 'Retry download' : 'Download movie'}</button></>}
      {percent !== null && <div className="flex items-center gap-3"><progress className="h-2 w-full accent-primary" max={100} value={percent} /><span>{percent}%</span></div>}
      <p role="status" className="text-sm">{status}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {history.length > 0 && <div><h3 className="font-serif text-lg font-semibold">Download history</h3>
        <ul className="mt-2 divide-y divide-border text-sm">{history.map((h, i) => <li key={i} className="py-2">{h.name}<span className="block text-muted-foreground">{h.result}, {h.date}</span></li>)}</ul></div>}
    </section>
  )
}
