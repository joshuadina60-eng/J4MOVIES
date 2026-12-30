'use client'
import { useEffect, useState } from 'react'

type Props = { movie: number; mediaType?: 'movie' | 'tv'; season?: number; episode?: number; compact?: boolean }
export function DownloadPanel({ movie, mediaType = 'movie', season, episode, compact = false }: Props) {
  const params = new URLSearchParams({ id: String(movie), type: mediaType })
  if (mediaType === 'tv') { params.set('season', String(season || 1)); params.set('episode', String(episode || 1)) }
  const [info, setInfo] = useState<any>(null), [error, setError] = useState(''), [status, setStatus] = useState('Checking authorised download…')
  const [percent, setPercent] = useState<number | null>(null), [busy, setBusy] = useState(false), [url, setUrl] = useState(''), [filename, setFilename] = useState('j4-movies.mp4')
  useEffect(() => { let active = true; setInfo(null); setError(''); setStatus('Checking authorised download…'); setUrl(''); fetch(`/api/download/info?${params}`, { cache: 'no-store' }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Download unavailable.'); if (active) { setInfo(d); setStatus('Authorised source available.') } }).catch(e => { if (active) { setError(e.message); setStatus('Download unavailable.') } }); return () => { active = false } }, [movie, mediaType, season, episode])
  async function start() {
    if (!info || busy) return
    setBusy(true); setError(''); setPercent(0); setUrl(''); setStatus('Starting preparation…')
    try {
      const created = await fetch(`/api/download/job?${params}`, { method: 'POST', cache: 'no-store' }); const c = await created.json(); if (!created.ok || !c.job) throw new Error(c.error || 'Could not start download.')
      let ready = false
      for (let i = 0; i < 1200; i++) { await new Promise(r => setTimeout(r, 1500)); const response = await fetch(`/api/download/job?job=${encodeURIComponent(c.job)}`, { cache: 'no-store' }); const d = await response.json(); if (!response.ok) throw new Error(d.error || 'Download job expired.'); if (d.status === 'failed') throw new Error(d.error || 'Processing failed.'); if (d.status === 'ready') { ready = true; break } setPercent(Number(d.percent) || 0); setStatus(`Preparing verified MP4… ${Number(d.percent) || 0}%`) }
      if (!ready) throw new Error('Processing timed out. Please retry.')
      const download = `/api/download/job?job=${encodeURIComponent(c.job)}&file=1`; setUrl(download); setFilename(`${String(info.title || 'J4 MOVIES').replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim() || 'J4 MOVIES'}.mp4`); setPercent(100); setStatus('Your file is ready. Tap Save file to download it.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Download failed.'); setStatus('Download failed.'); setPercent(null) } finally { setBusy(false) }
  }
  return <section className={compact ? 'mt-5 rounded-xl border border-white/10 bg-white/[0.035] p-4' : 'mt-8 space-y-4'} aria-label="Smart download">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Smart Download</h3><p className="text-xs text-muted-foreground">Only administrator-approved direct files are downloadable.</p></div><span className="text-xs text-muted-foreground">{info ? 'Available' : error ? 'Unavailable' : 'Checking'}</span></div>
    {info && <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4"><div>Format<strong className="block text-foreground">MP4 output</strong></div><div>Source<strong className="block text-foreground">{info.metadata?.container || 'Unknown'}</strong></div><div>Resolution<strong className="block text-foreground">{info.metadata?.video?.width ? `${info.metadata.video.width}×${info.metadata.video.height}` : 'Unknown'}</strong></div><div>Size<strong className="block text-foreground">{info.metadata?.size ? `${(info.metadata.size / 1048576).toFixed(1)} MB` : 'Remote / unknown'}</strong></div></div>}
    {info?.metadata?.video && <p className="text-xs text-muted-foreground">Video: {info.metadata.video.codec_name || 'unknown'} · Audio tracks: {info.metadata.audio?.length || 0} · Subtitle tracks: {info.metadata.subtitles?.length || 0}</p>}
    {percent !== null && <progress className="h-2 w-full accent-primary" max={100} value={percent} />}
    <p role="status" className="text-sm text-muted-foreground">{status}</p>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <button type="button" onClick={start} disabled={!info || busy} className="pill pill-solid disabled:cursor-not-allowed disabled:opacity-50">{busy ? `Preparing${percent === null ? '…' : ` ${percent}%`}` : 'Prepare authorised file'}</button>{url && !busy && <a href={url} download={filename} className="pill pill-solid inline-flex">Save file</a>}
  </section>
}
