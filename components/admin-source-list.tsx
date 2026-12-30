'use client'

import { useCallback, useEffect, useState } from 'react'
import { upload } from '@vercel/blob/client'
import { LoaderCircleIcon, Trash2Icon } from 'lucide-react'
import type { AdminLimits } from '@/components/admin-panel'
import { Button } from '@/components/ui/button'
import { extensionOf, isAllowedVideoExtension, videoContentType } from '@/lib/media-rules'

type SourceSummary = {
  key: string
  title: string
  year: number
  rights: string
  src: string
  kind: 'local' | 'blob' | 'remote'
  file: string | null
  bytes: number | null
  exists: boolean
  subtitles: number
}

const field = 'mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Unknown'
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

export function AdminSourceList({ limits }: { limits?: AdminLimits }) {
  const [sources, setSources] = useState<SourceSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [mediaManagement, setMediaManagement] = useState(true)
  const [listError, setListError] = useState('')

  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie')
  const [id, setId] = useState('')
  const [season, setSeason] = useState('1')
  const [episode, setEpisode] = useState('1')
  const [title, setTitle] = useState('')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [rights, setRights] = useState('I own this file or have permission to distribute it.')
  const [rightsConfirmed, setRightsConfirmed] = useState(false)
  const [sourceUrl, setSourceUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const [busy, setBusy] = useState(false)
  const [uploadPercent, setUploadPercent] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmKey, setConfirmKey] = useState<string | null>(null)

  const loadSources = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/admin/sources', { cache: 'no-store' })
      const body = await response.json().catch(() => ({}))
      if (response.status === 401) {
        setListError('Your admin session expired. Sign in again.')
        return
      }
      if (!response.ok) throw new Error(body?.error || 'The registered sources could not be loaded.')
      setSources((body.data ?? []) as SourceSummary[])
      setMediaManagement(body.mediaManagement !== false)
      setListError('')
    } catch (reason) {
      setListError(reason instanceof Error ? reason.message : 'The registered sources could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSources()
  }, [loadSources])

  function uploadFile(selected: File, query: URLSearchParams, onDone: () => void) {
    query.set('mode', 'upload')
    query.set('filename', selected.name)
    setBusy(true)
    setUploadPercent(0)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/admin/upload?${query.toString()}`)
    xhr.setRequestHeader('Content-Type', selected.type || 'application/octet-stream')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setUploadPercent(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onerror = () => {
      setError('The upload failed. Check the connection and the server logs.')
      setBusy(false)
      setUploadPercent(null)
      onDone()
    }
    xhr.onload = () => {
      let data: { error?: string; title?: string; bytes?: number } = {}
      try {
        data = JSON.parse(xhr.responseText) as typeof data
      } catch {
        data = {}
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        setMessage(`Uploaded ${data.title ?? selected.name}${data.bytes ? ` (${formatBytes(data.bytes)})` : ''}.`)
        setError('')
        setFile(null)
        setRightsConfirmed(false)
        setUploadPercent(null)
        setBusy(false)
        void loadSources().finally(onDone)
      } else {
        setError(data.error || `Upload failed (${xhr.status}).`)
        setUploadPercent(null)
        setBusy(false)
        onDone()
      }
    }
    xhr.send(selected)
  }

  async function uploadFileToBlob(selected: File, query: URLSearchParams, onDone: () => void) {
    const extension = extensionOf(selected.name)
    if (!isAllowedVideoExtension(extension)) {
      setError('Choose an .mp4, .m4v, .webm, .mov or .ogv video file.')
      onDone()
      return
    }
    const label = mediaType === 'tv' ? `tv-${id.trim()}-s${season}-e${episode}` : `m-${id.trim()}`
    const pathname = `j4/media/${label}-${crypto.randomUUID()}${extension}`
    const contentType = videoContentType(selected.name)
    setBusy(true)
    setUploadPercent(0)
    try {
      const blob = await upload(pathname, selected, {
        access: 'public',
        handleUploadUrl: '/api/admin/blob-upload',
        contentType: contentType !== 'application/octet-stream' ? contentType : selected.type || 'application/octet-stream',
        multipart: selected.size > 64 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setUploadPercent(Math.min(100, Math.max(0, Math.round(percentage)))),
      })

      query.set('mode', 'blob')
      query.set('pathname', blob.pathname)
      const response = await fetch(`/api/admin/upload?${query.toString()}`, { method: 'POST', cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `Registration failed (${response.status}).`)

      setMessage(
        `Uploaded ${data.title ?? selected.name}${data.bytes ? ` (${formatBytes(data.bytes)})` : ''} to Vercel Blob storage.`,
      )
      setError('')
      setFile(null)
      setRightsConfirmed(false)
      await loadSources()
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : 'The upload failed.'
      setError(
        /client token/i.test(text)
          ? 'The upload was not authorised. Check that your admin session is still signed in and try again.'
          : text,
      )
    } finally {
      setUploadPercent(null)
      setBusy(false)
      onDone()
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setMessage('')
    setError('')

    if (!id.trim() || !title.trim() || !rights.trim() || !rightsConfirmed || (!file && !sourceUrl.trim())) {
      setError('Fill in every field, confirm the rights statement and choose a file or direct URL.')
      return
    }

    const query = new URLSearchParams({
      movie: id.trim(),
      type: mediaType,
      title: title.trim(),
      year,
      rights: rights.trim(),
      rightsConfirmed: 'true',
    })
    if (mediaType === 'tv') {
      query.set('season', season)
      query.set('episode', episode)
    }

    const link = sourceUrl.trim()
    if (link) {
      query.set('mode', 'link')
      query.set('url', link)
      setBusy(true)
      try {
        const response = await fetch(`/api/admin/upload?${query.toString()}`, { method: 'POST', cache: 'no-store' })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`)
        setMessage(`Registered the authorised direct file for ${data.title}.`)
        setSourceUrl('')
        setRightsConfirmed(false)
        await loadSources()
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Registration failed.')
      } finally {
        setBusy(false)
      }
      return
    }

    if (file && limits && file.size > limits.maxUploadBytes) {
      setError(`Choose a file smaller than ${formatBytes(limits.maxUploadBytes)}.`)
      return
    }
    if (file) {
      if (limits?.uploadMode === 'blob') uploadFileToBlob(file, query, () => undefined)
      else uploadFile(file, query, () => undefined)
    }
  }

  async function removeSource(key: string) {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch(`/api/admin/sources?key=${encodeURIComponent(key)}`, {
        method: 'DELETE',
        cache: 'no-store',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The source could not be removed.')
      setMessage(data.fileDeleted ? 'Source and uploaded file removed.' : 'Source removed from the catalog.')
      setConfirmKey(null)
      await loadSources()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The source could not be removed.')
    } finally {
      setBusy(false)
    }
  }

  const accepted = limits?.videoExtensions?.length
    ? `${limits.videoExtensions.join(',')},video/mp4,video/webm,video/quicktime,video/ogg`
    : '.mp4,.m4v,.webm,.mov,.ogv,video/mp4,video/webm,video/quicktime,video/ogg'

  return (
    <div className="space-y-6">
      {!mediaManagement && (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Media uploads and source registration are unavailable on this deployment. Connect a Vercel Blob store
          (BLOB_READ_WRITE_TOKEN) on serverless hosts, or use a persistent Node host with disk access for uploads and
          FFmpeg downloads. See DEPLOYMENT.md.
        </p>
      )}

      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-border bg-card p-5" aria-label="Register an authorised media source">
        <div>
          <h2 className="font-semibold">Register an authorised file</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Register a movie or a single TV episode that you own or are permitted to distribute.{' '}
            {limits?.uploadMode === 'blob'
              ? 'Files upload directly to Vercel Blob storage and stream from its CDN.'
              : 'Files are inspected with FFprobe before they are saved.'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-media-type" className="text-sm font-medium">
              Content type
            </label>
            <select
              id="admin-media-type"
              className={field}
              value={mediaType}
              onChange={(event) => setMediaType(event.target.value as 'movie' | 'tv')}
            >
              <option value="movie">Movie</option>
              <option value="tv">TV episode</option>
            </select>
          </div>
          <div>
            <label htmlFor="admin-tmdb-id" className="text-sm font-medium">
              TMDB {mediaType === 'tv' ? 'series' : 'movie'} ID
            </label>
            <input
              id="admin-tmdb-id"
              className={field}
              value={id}
              onChange={(event) => setId(event.target.value)}
              inputMode="numeric"
              pattern="[0-9]{1,12}"
              required
            />
          </div>
        </div>

        {mediaType === 'tv' && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="admin-season" className="text-sm font-medium">
                Season number
              </label>
              <input id="admin-season" className={field} type="number" min="1" max="200" value={season} onChange={(event) => setSeason(event.target.value)} required />
            </div>
            <div>
              <label htmlFor="admin-episode" className="text-sm font-medium">
                Episode number
              </label>
              <input id="admin-episode" className={field} type="number" min="1" max="5000" value={episode} onChange={(event) => setEpisode(event.target.value)} required />
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-title" className="text-sm font-medium">
              {mediaType === 'tv' ? 'Episode title' : 'Movie title'}
            </label>
            <input id="admin-title" className={field} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={180} />
          </div>
          <div>
            <label htmlFor="admin-year" className="text-sm font-medium">
              Release year
            </label>
            <input id="admin-year" className={field} type="number" min="1888" max="2200" value={year} onChange={(event) => setYear(event.target.value)} required />
          </div>
        </div>

        <div>
          <label htmlFor="admin-rights" className="text-sm font-medium">
            Rights / permission details
          </label>
          <input id="admin-rights" className={field} value={rights} onChange={(event) => setRights(event.target.value)} required maxLength={500} />
        </div>

        <div className="rounded-xl border border-border bg-background/50 p-4">
          <label htmlFor="admin-url" className="text-sm font-medium">
            Paste an approved direct video-file URL (optional)
          </label>
          <input
            id="admin-url"
            className={field}
            type="url"
            value={sourceUrl}
            onChange={(event) => {
              setSourceUrl(event.target.value)
              if (event.target.value.trim()) setFile(null)
            }}
            placeholder="https://approved-host.example/video.mp4"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Only HTTPS direct files from hosts listed in DOWNLOAD_ALLOWED_HOSTS are accepted. Redirects are not followed
            and the server enforces the configured size limit.
          </p>
        </div>

        <div>
          <label htmlFor="admin-file" className="text-sm font-medium">
            Or upload a video file ({limits?.videoExtensions?.join(', ') ?? '.mp4, .m4v, .webm, .mov, .ogv'})
          </label>
          <input
            id="admin-file"
            className={field}
            type="file"
            accept={accepted}
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null
              setFile(next)
              if (next) setSourceUrl('')
            }}
          />
        </div>

        {file && (
          <p className="text-xs text-muted-foreground">
            {file.name} · {formatBytes(file.size)}
            {limits ? ` · limit ${formatBytes(limits.maxUploadBytes)}` : ''}
          </p>
        )}

        {uploadPercent !== null && (
          <div>
            <progress className="h-2 w-full accent-primary" max={100} value={uploadPercent} aria-label="Upload progress" />
            <p className="mt-1 text-xs text-muted-foreground">Uploading… {uploadPercent}%</p>
          </div>
        )}

        <label className="flex items-start gap-3 text-sm text-foreground/80">
          <input
            type="checkbox"
            checked={rightsConfirmed}
            onChange={(event) => setRightsConfirmed(event.target.checked)}
            className="mt-1 accent-primary"
            required
          />
          <span>I confirm I own this video or have permission to host, watermark and distribute it.</span>
        </label>

        <button
          type="submit"
          disabled={busy || !rightsConfirmed || (!file && !sourceUrl.trim()) || !mediaManagement}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />}
          {busy ? 'Processing…' : sourceUrl.trim() ? 'Register direct file' : 'Upload video'}
        </button>

        {message && (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

      <section className="rounded-2xl border border-border bg-card p-5" aria-label="Registered sources">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Registered sources</h2>
          <span className="text-xs text-muted-foreground">{sources.length} registered</span>
        </div>

        {listError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {listError}
          </p>
        )}

        {loading ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading registered sources…</p>
        ) : sources.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No authorised sources are registered yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {sources.map((source) => (
              <li key={source.key} className="rounded-xl border border-border bg-background/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {source.title} <span className="text-muted-foreground">({source.year})</span>
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {source.key} ·{' '}
                      {source.kind === 'local'
                        ? `local file: ${source.file ?? 'unknown'}`
                        : source.kind === 'blob'
                          ? `blob storage: ${source.file ?? 'unknown'}`
                          : `remote host: ${source.file ?? 'unknown'}`}{' '}
                      · {source.kind === 'remote' ? 'remote' : formatBytes(source.bytes)}{' '}
                      {source.kind !== 'remote' && !source.exists ? '· file missing' : ''}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Rights: {source.rights}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {confirmKey === source.key ? (
                      <>
                        <Button type="button" variant="outline" size="sm" onClick={() => setConfirmKey(null)} disabled={busy}>
                          Keep
                        </Button>
                        <Button type="button" variant="destructive" size="sm" onClick={() => void removeSource(source.key)} disabled={busy}>
                          Confirm remove
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmKey(source.key)}
                        disabled={busy || !mediaManagement}
                      >
                        <Trash2Icon aria-hidden="true" />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
