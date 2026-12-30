'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { upload } from '@vercel/blob/client'
import { LoaderCircleIcon, PencilIcon, ShieldCheckIcon, Trash2Icon } from 'lucide-react'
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
  origin: 'primary' | 'upload'
  manageable: boolean
  shadowed?: boolean
  custom?: boolean
  description?: string
  poster?: string
}

type PrimaryInfo = {
  configured: boolean
  count: number
  remoteManifest: boolean
}

type DetailsDraft = {
  description: string
  posterUrl: string
  posterFile: File | null
  subtitleFiles: File[]
  subtitleLabel: string
  subtitleLang: string
}

const emptyDetails = (): DetailsDraft => ({
  description: '',
  posterUrl: '',
  posterFile: null,
  subtitleFiles: [],
  subtitleLabel: 'English',
  subtitleLang: 'en',
})

function hasDetails(draft: DetailsDraft): boolean {
  return Boolean(draft.description.trim() || draft.posterUrl.trim() || draft.posterFile || draft.subtitleFiles.length)
}

const field = 'mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm'
const SUBTITLE_MAX_BYTES = 300 * 1024

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Unknown'
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

function labelFromFilename(name: string): string {
  return name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[._-]+/g, ' ')
    .trim()
    .slice(0, 60) || 'Subtitle'
}

/** Downsizes a poster in the browser so the uploaded image stays small. */
async function shrinkPosterImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error('The poster image could not be read. Choose a JPG, PNG, WebP or AVIF image.')
  const maxWidth = 800
  const scale = Math.min(1, maxWidth / bitmap.width)
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The poster image could not be processed.')
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error('The poster image could not be processed.')
  return blob
}

function DetailsFields({
  draft,
  setDraft,
  posterUploadEnabled,
  idPrefix,
}: {
  draft: DetailsDraft
  setDraft: (next: DetailsDraft) => void
  posterUploadEnabled: boolean
  idPrefix: string
}) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-background/50 p-4">
      <div>
        <h3 className="text-sm font-semibold">Details &amp; subtitles (optional)</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          These describe the uploaded title and are shown on its catalogue page when it is a title that is not in
          TMDB. Subtitles must be .vtt or .srt files up to 300 KB; SRT is converted to WebVTT on the server.
        </p>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-description`} className="text-sm font-medium">
          Description / synopsis
        </label>
        <textarea
          id={`${idPrefix}-description`}
          className={`${field} min-h-20`}
          value={draft.description}
          maxLength={2000}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          placeholder="Short description shown on the title page."
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-poster-url`} className="text-sm font-medium">
            Poster image URL (optional)
          </label>
          <input
            id={`${idPrefix}-poster-url`}
            className={field}
            type="url"
            value={draft.posterUrl}
            onChange={(event) => setDraft({ ...draft, posterUrl: event.target.value, posterFile: null })}
            placeholder="https://approved-host.example/poster.jpg"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            HTTPS image (.jpg, .png, .webp, .avif) on a host listed in DOWNLOAD_ALLOWED_HOSTS.
          </p>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-poster-file`} className="text-sm font-medium">
            {posterUploadEnabled ? 'Or upload a poster image (optional)' : 'Poster file upload'}
          </label>
          <input
            id={`${idPrefix}-poster-file`}
            className={field}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            disabled={!posterUploadEnabled}
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null
              setDraft({ ...draft, posterFile: next, posterUrl: next ? '' : draft.posterUrl })
            }}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {posterUploadEnabled
              ? 'Stored in Vercel Blob storage under the J4 posters path.'
              : 'Poster file uploads need Vercel Blob storage. Paste an approved HTTPS poster URL instead.'}
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_140px_1fr]">
        <div>
          <label htmlFor={`${idPrefix}-subtitle-file`} className="text-sm font-medium">
            Subtitle files (.vtt, .srt)
          </label>
          <input
            id={`${idPrefix}-subtitle-file`}
            className={field}
            type="file"
            accept=".vtt,.srt,text/vtt"
            multiple
            onChange={(event) => setDraft({ ...draft, subtitleFiles: Array.from(event.target.files ?? []) })}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-subtitle-lang`} className="text-sm font-medium">
            Language code
          </label>
          <input
            id={`${idPrefix}-subtitle-lang`}
            className={field}
            value={draft.subtitleLang}
            maxLength={10}
            onChange={(event) => setDraft({ ...draft, subtitleLang: event.target.value })}
            placeholder="en"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-subtitle-label`} className="text-sm font-medium">
            Track label
          </label>
          <input
            id={`${idPrefix}-subtitle-label`}
            className={field}
            value={draft.subtitleLabel}
            maxLength={60}
            onChange={(event) => setDraft({ ...draft, subtitleLabel: event.target.value })}
            placeholder="English"
          />
        </div>
      </div>
      {draft.subtitleFiles.length > 1 && (
        <p className="text-xs text-muted-foreground">Multiple files are labelled from their file names using the same language code.</p>
      )}
    </div>
  )
}

export function AdminSourceList({ limits }: { limits?: AdminLimits }) {
  const [sources, setSources] = useState<SourceSummary[]>([])
  const [primary, setPrimary] = useState<PrimaryInfo>({ configured: false, count: 0, remoteManifest: false })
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
  const [draft, setDraft] = useState<DetailsDraft>(emptyDetails)

  const [busy, setBusy] = useState(false)
  const [uploadPercent, setUploadPercent] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmKey, setConfirmKey] = useState<string | null>(null)

  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<DetailsDraft>(emptyDetails)
  const editSectionRef = useRef<HTMLFormElement>(null)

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
      if (body.primary) setPrimary(body.primary as PrimaryInfo)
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

  /** Validates and converts detail inputs into the PATCH payload for an upload. */
  async function buildDetailsPayload(key: string, details: DetailsDraft): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = { key }
    if (details.description.trim()) payload.description = details.description.trim()

    let poster = details.posterUrl.trim()
    if (details.posterFile) {
      if (limits?.uploadMode !== 'blob') {
        throw new Error('Poster files need Vercel Blob storage on this deployment. Paste an approved HTTPS poster URL instead.')
      }
      const image = await shrinkPosterImage(details.posterFile)
      const uploaded = await upload(`j4/posters/poster-${crypto.randomUUID()}.jpg`, image, {
        access: 'public',
        handleUploadUrl: '/api/admin/blob-upload',
        contentType: 'image/jpeg',
        multipart: false,
      })
      poster = uploaded.url
    }
    if (poster) payload.poster = poster

    if (details.subtitleFiles.length > 0) {
      const lang = details.subtitleLang.trim().toLowerCase()
      if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/.test(lang)) {
        throw new Error('Subtitle language must be a code such as en, fr or pt-BR.')
      }
      const tracks: { label: string; lang: string; vtt: string }[] = []
      for (const subtitleFile of details.subtitleFiles) {
        const ext = extensionOf(subtitleFile.name)
        if (ext !== '.vtt' && ext !== '.srt') throw new Error(`Subtitle "${subtitleFile.name}" must be a .vtt or .srt file.`)
        if (subtitleFile.size > SUBTITLE_MAX_BYTES) throw new Error(`Subtitle "${subtitleFile.name}" is larger than 300 KB.`)
        const text = await subtitleFile.text()
        if (!text.trim()) throw new Error(`Subtitle "${subtitleFile.name}" is empty.`)
        tracks.push({
          label: details.subtitleFiles.length > 1 ? labelFromFilename(subtitleFile.name) : details.subtitleLabel.trim() || 'English',
          lang,
          vtt: text,
        })
      }
      payload.addSubtitles = tracks
    }
    return payload
  }

  async function saveDetails(key: string, details: DetailsDraft): Promise<void> {
    const payload = await buildDetailsPayload(key, details)
    if (Object.keys(payload).length === 1) return
    const response = await fetch('/api/admin/sources', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(body?.error || `Saving details failed (${response.status}).`)
  }

  function uploadFileToServer(selected: File, query: URLSearchParams): Promise<{ title?: string; content?: string; bytes?: number }> {
    query.set('mode', 'upload')
    query.set('filename', selected.name)
    setUploadPercent(0)
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `/api/admin/upload?${query.toString()}`)
      xhr.setRequestHeader('Content-Type', selected.type || 'application/octet-stream')
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) setUploadPercent(Math.round((event.loaded / event.total) * 100))
      }
      xhr.onerror = () => reject(new Error('The upload failed. Check the connection and the server logs.'))
      xhr.onload = () => {
        let data: { error?: string; title?: string; content?: string; bytes?: number } = {}
        try {
          data = JSON.parse(xhr.responseText) as typeof data
        } catch {
          data = {}
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data)
        else reject(new Error(data.error || `Upload failed (${xhr.status}).`))
      }
      xhr.send(selected)
    })
  }

  async function uploadFileToBlob(
    selected: File,
    query: URLSearchParams,
  ): Promise<{ title?: string; content?: string; bytes?: number }> {
    const extension = extensionOf(selected.name)
    if (!isAllowedVideoExtension(extension)) {
      throw new Error('Choose an .mp4, .m4v, .webm, .mov or .ogv video file.')
    }
    const label = mediaType === 'tv' ? `tv-${id.trim() || 'series'}-s${season}-e${episode}` : `m-${id.trim() || 'custom'}`
    const pathname = `j4/media/${label}-${crypto.randomUUID()}${extension}`
    const contentType = videoContentType(selected.name)
    setUploadPercent(0)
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
    return data as { title?: string; content?: string; bytes?: number }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setMessage('')
    setError('')

    const custom = mediaType === 'movie' && !id.trim()
    if (!title.trim() || !rights.trim() || !rightsConfirmed || (!file && !sourceUrl.trim())) {
      setError('Fill in the title, rights fields, confirm the rights statement and choose a file or direct URL.')
      return
    }
    if (mediaType === 'tv' && !id.trim()) {
      setError('TV uploads need the TMDB series id; season and episode numbers are attached to that series.')
      return
    }

    const query = new URLSearchParams({
      type: mediaType,
      title: title.trim(),
      year,
      rights: rights.trim(),
      rightsConfirmed: 'true',
    })
    if (id.trim()) query.set('movie', id.trim())
    if (mediaType === 'tv') {
      query.set('season', season)
      query.set('episode', episode)
    }

    setBusy(true)
    try {
      let data: { title?: string; content?: string; bytes?: number }
      const link = sourceUrl.trim()
      if (link) {
        query.set('mode', 'link')
        query.set('url', link)
        const response = await fetch(`/api/admin/upload?${query.toString()}`, { method: 'POST', cache: 'no-store' })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`)
        data = body
      } else if (file) {
        if (limits && file.size > limits.maxUploadBytes) {
          throw new Error(`Choose a file smaller than ${formatBytes(limits.maxUploadBytes)}.`)
        }
        if (limits?.uploadMode === 'blob') {
          try {
            data = await uploadFileToBlob(file, query)
          } catch (reason) {
            const text = reason instanceof Error ? reason.message : 'The upload failed.'
            throw new Error(
              /client token/i.test(text)
                ? 'The upload was not authorised. Check that your admin session is still signed in and try again.'
                : text,
            )
          }
        } else {
          data = await uploadFileToServer(file, query)
        }
      } else {
        throw new Error('Choose a file or direct URL.')
      }

      if (hasDetails(draft) && data.content) {
        await saveDetails(data.content, draft)
      }
      setMessage(
        `Added ${data.title ?? title.trim()}${data.bytes ? ` (${formatBytes(data.bytes)})` : ''} as a secondary library source.`,
      )
      setSourceUrl('')
      setFile(null)
      setRightsConfirmed(false)
      setTitle('')
      if (custom) setId('')
      setDraft(emptyDetails())
      await loadSources()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The upload failed.')
    } finally {
      setUploadPercent(null)
      setBusy(false)
    }
  }

  async function submitEdit(event: React.FormEvent, key: string) {
    event.preventDefault()
    if (busy) return
    try {
      setBusy(true)
      setError('')
      setMessage('')
      await saveDetails(key, editDraft)
      setMessage('Details saved for the uploaded title.')
      setEditingKey(null)
      setEditDraft(emptyDetails())
      await loadSources()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The details could not be saved.')
    } finally {
      setBusy(false)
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
      setMessage(data.fileDeleted ? 'Upload and its file removed.' : 'Upload removed from the catalog.')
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
  const isCustomDraft = mediaType === 'movie' && !id.trim()
  const posterUploadEnabled = limits?.uploadMode === 'blob'
  const uploads = sources.filter((source) => source.origin === 'upload')

  return (
    <div className="space-y-6">
      {!mediaManagement && (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Media uploads and source registration are unavailable on this deployment. Connect a Vercel Blob store
          (BLOB_READ_WRITE_TOKEN) on serverless hosts, or use a persistent Node host with disk access for uploads and
          FFmpeg downloads. See DEPLOYMENT.md.
        </p>
      )}

      <section className="rounded-2xl border border-border bg-card p-5" aria-label="Streaming source policy">
        <h2 className="font-semibold">How sources are used</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The primary streaming catalogue is the configured, authorised media-source manifest. Administrator uploads
          below are a secondary source: they only play titles that are missing from the primary catalogue, and they
          never replace or shadow a primary source.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {primary.configured
            ? `${primary.count} primary source${primary.count === 1 ? '' : 's'} loaded${primary.remoteManifest ? ' from the remote manifest (J4_PRIMARY_SOURCES_URL)' : ' from the server manifest (content/primary-sources.json)'}.`
            : 'No primary sources are configured yet. Add authorised direct files (HTTPS on DOWNLOAD_ALLOWED_HOSTS, or bundled /media files under public/media) to J4_PRIMARY_SOURCES_URL or content/primary-sources.json (see content/primary-sources.example.json). Until then only administrator uploads are available.'}
        </p>
      </section>

      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-border bg-card p-5" aria-label="Add a missing title">
        <div>
          <h2 className="font-semibold">Add a missing title (secondary upload)</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload a movie or single TV episode that is missing from the primary catalogue and that you own or are
            permitted to distribute.{' '}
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
              TMDB {mediaType === 'tv' ? 'series' : 'movie'} ID {mediaType === 'movie' ? '(optional)' : ''}
            </label>
            <input
              id="admin-tmdb-id"
              className={field}
              value={id}
              onChange={(event) => setId(event.target.value.replace(/[^0-9]/g, ''))}
              inputMode="numeric"
              pattern="[0-9]{0,12}"
              required={mediaType === 'tv'}
              aria-describedby="admin-tmdb-id-hint"
            />
            <p id="admin-tmdb-id-hint" className="mt-1 text-xs text-muted-foreground">
              {mediaType === 'tv'
                ? 'The episode is attached to this existing series in the catalogue.'
                : 'Leave empty to add a movie that is not in TMDB as a new J4 MOVIES library title.'}
            </p>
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

        <DetailsFields draft={draft} setDraft={setDraft} posterUploadEnabled={posterUploadEnabled} idPrefix="new" />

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
          <span>I confirm I own this video or have permission to host and distribute it, and it is missing from the primary catalogue.</span>
        </label>

        <button
          type="submit"
          disabled={busy || !rightsConfirmed || (!file && !sourceUrl.trim()) || !mediaManagement}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />}
          {busy ? 'Processing…' : isCustomDraft ? 'Add library movie' : sourceUrl.trim() ? 'Register direct file' : 'Upload video'}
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
          <span className="text-xs text-muted-foreground">
            {primary.count} primary · {uploads.length} admin upload{uploads.length === 1 ? '' : 's'}
          </span>
        </div>

        {listError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {listError}
          </p>
        )}

        {loading ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading registered sources…</p>
        ) : sources.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No sources are registered yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {sources.map((source) => (
              <li key={`${source.origin}-${source.key}`} className="rounded-xl border border-border bg-background/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium break-words">
                        {source.title} <span className="text-muted-foreground">({source.year})</span>
                      </p>
                      {source.origin === 'primary' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-primary uppercase">
                          <ShieldCheckIcon aria-hidden="true" className="size-3" /> Primary source
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-muted-foreground uppercase">
                          Admin upload{source.custom ? ' · library title' : ''}
                        </span>
                      )}
                      {source.shadowed && (
                        <span className="rounded-full border border-border px-2 py-0.5 text-[0.65rem] text-muted-foreground">
                          Primary source active for this title
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {source.key} ·{' '}
                      {source.kind === 'local'
                        ? `local file: ${source.file ?? 'unknown'}`
                        : source.kind === 'blob'
                          ? `blob storage: ${source.file ?? 'unknown'}`
                          : `remote host: ${source.file ?? 'unknown'}`}{' '}
                      · {source.kind === 'remote' ? 'remote' : formatBytes(source.bytes)}{' '}
                      {source.kind !== 'remote' && !source.exists ? '· file missing' : ''}
                      {source.subtitles > 0 ? ` · ${source.subtitles} subtitle track${source.subtitles === 1 ? '' : 's'}` : ''}
                    </p>
                    {source.origin === 'upload' && source.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{source.description}</p>
                    )}
                    {source.origin === 'upload' && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {source.poster ? 'Poster attached' : 'No poster'} · Rights: {source.rights}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {source.origin === 'primary' ? (
                      <span className="text-xs text-muted-foreground">Managed by server configuration</span>
                    ) : editingKey === source.key ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => setEditingKey(null)} disabled={busy}>
                        Close
                      </Button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingKey(source.key)
                            setEditDraft(emptyDetails())
                            setError('')
                            setMessage('')
                            window.requestAnimationFrame(() => editSectionRef.current?.scrollIntoView({ block: 'nearest' }))
                          }}
                          disabled={busy || !mediaManagement}
                        >
                          <PencilIcon aria-hidden="true" /> Details
                        </Button>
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
                      </>
                    )}
                  </div>
                </div>

                {editingKey === source.key && source.origin === 'upload' && (
                  <form
                    ref={editSectionRef}
                    onSubmit={(event) => void submitEdit(event, source.key)}
                    className="mt-4 space-y-4 border-t border-border pt-4"
                    aria-label={`Edit details for ${source.title}`}
                  >
                    <DetailsFields
                      draft={editDraft}
                      setDraft={setEditDraft}
                      posterUploadEnabled={posterUploadEnabled}
                      idPrefix={`edit-${source.key}`}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={busy || !hasDetails(editDraft)}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />}
                        Save details
                      </button>
                      <span className="text-xs text-muted-foreground">
                        Leaving a field empty keeps what is already saved.
                      </span>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
