# Deployment

J4 MOVIES has two runtime profiles. Both render the catalogue. Media can live in **Vercel Blob** (works on Vercel/serverless and any Node host with `BLOB_READ_WRITE_TOKEN`) or on a persistent Node disk; only a Node host can also run FFmpeg download jobs.

| Capability | Node host (Render / Docker / VPS) | Vercel / serverless |
| --- | --- | --- |
| TMDB catalogue, search, detail pages | Yes | Yes |
| Admin sign-in, source list | Yes | Yes |
| Upload / link registration, source removal | Yes (disk or Blob) | Yes with Vercel Blob; otherwise `501` |
| Playback of registered files | Yes (disk or Blob) | Yes from Vercel Blob (CDN, native Range requests) |
| Downloads of registered files | Yes (watermarked FFmpeg MP4) | Yes — browser saves the authorised file directly; the FFmpeg watermark job returns `501` |
| `/api/health` media checks | Yes | Reports `mediaBackend`, `blobStorageConfigured`, `mediaManagementAvailable` |

Vercel functions have an ephemeral `/tmp`, a read-only bundle, a 4.5 MB request-body limit, short request lifetimes and no FFmpeg binary. With a Vercel Blob store connected (`BLOB_READ_WRITE_TOKEN`):

- Admin uploads go **directly from the browser to Vercel Blob** with short-lived, admin-issued client tokens (`/api/admin/blob-upload`), so large movies are not limited by the function body size.
- The source catalog is stored as versioned JSON objects under `j4/catalog/` in the same public store; readers list the prefix and fetch the newest version, which avoids stale CDN copies right after an admin change.
- Playback returns the public Blob URL (`<store>.public.blob.vercel-storage.com`) so the video streams from the Blob CDN instead of a function; `/api/media/:id` redirects there for compatibility.
- Downloads: when a title has a registered file (primary source or admin upload), `/api/download/info` reports `direct: true` and `/api/download/file` streams it as an attachment. The FFmpeg watermark job (`POST /api/download/job`) still returns `501` on serverless hosts.

Without a Blob token, serverless deployments behave as catalogue-only and media routes return `501` with an explanation. `J4_MEDIA_STORAGE=local` forces disk storage on a Node host even when a Blob token is present.

## Media sources: primary catalogue vs administrator uploads

J4 MOVIES has two source tiers, resolved in this order for every playback and download request (`lib/sources.ts`):

1. **Primary (authorised) sources — the main streaming catalogue.** Configured by the operator, never through the admin form:
   - `J4_PRIMARY_SOURCES_URL` — HTTPS URL of a JSON manifest (takes precedence, cached 5 minutes, last known copy kept if unreachable), or
   - `content/primary-sources.json` (or `J4_PRIMARY_SOURCES_PATH`) — same JSON, committed or mounted on the server.
2. **Administrator uploads — a secondary source only.** Entered in `/admin` for movies or episodes that are missing from the primary catalogue. They are stored in the upload catalog (Vercel Blob JSON or `J4_CATALOG_PATH`) and never shadow a primary entry: the upload API returns `409` for a key the manifest already carries, and deleting/editing primary keys is refused.

Manifest format (keys are TMDB movie ids or `tv:<seriesId>:<season>:<episode>`; see `content/primary-sources.example.json`):

```json
{
  "697843": {
    "title": "Extraction 2",
    "year": 2023,
    "rights": "Authorised direct file from our licensed content partner (agreement ref ...)",
    "src": "https://media.your-provider.example/movies/extraction-2.mp4",
    "subtitles": [
      { "label": "English", "lang": "en", "src": "https://media.your-provider.example/subs/extraction-2.en.vtt" }
    ]
  },
  "tv:1396:1:1": {
    "title": "Pilot",
    "year": 2008,
    "rights": "Authorised direct file ...",
    "src": "https://media.your-provider.example/tv/breaking-bad-s01e01.mp4"
  }
}
```

- Every `src` (and subtitle `src`) must be either an HTTPS direct file (`.mp4`, `.m4v`, `.webm`, `.mov`, `.ogv`; subtitles `.vtt`/`.srt`) on a host listed in `DOWNLOAD_ALLOWED_HOSTS`, or an operator-bundled file under `public/media/` referenced as `/media/<file>`. Entries on other hosts, `http://` URLs, Blob records and paths outside `public/media/` are ignored. Invalid entries are skipped and logged; the rest of the catalogue still plays.
- The committed `content/primary-sources.json` maps Extraction 2 (`697843`) to a bundled, rights-cleared **synthetic test clip** (`public/media/extraction-2-test-source.mp4`, with English captions) so the full watch/download flow can be verified on any deployment. It is not the feature film and is labelled as such in the manifest and player. To carry the real title, replace that one entry's `src` (and subtitle `src`) with your licensed direct file URL on a host listed in `DOWNLOAD_ALLOWED_HOSTS` — do not commit a feature film to `public/media/`.
- `DOWNLOAD_ALLOWED_HOSTS` also governs the secondary upload path: admins can register a direct HTTPS file URL only on those hosts.
- If a title has no primary entry, the resolver checks administrator uploads; if neither has it, playback and download return a clear “not available” message. The player shows its normal error state and never reveals source URLs or provider names.

### Administrator uploads (secondary)

- Upload a movie or a single TV episode; leave the TMDB id empty for a movie that is not in TMDB — it is registered under a reserved id (`9000000001+`) and appears in the home “Added to the library” rail, search results and `/movies/<id>`.
- Optional metadata saved through `PATCH /api/admin/sources`: description, poster (uploaded image through Vercel Blob under `j4/posters/`, or an HTTPS image URL on an allowed host) and up to 6 subtitle tracks (`.vtt`/`.srt`, converted to WebVTT and stored inline). Posters are served through `/api/poster/<id>`, so storage hosts are not exposed to customers.
- Files: Vercel Blob (direct browser upload) on Vercel, or `public/media` on a Node host. Every upload is inspected (size, extension, FFprobe on Node) and the rights confirmation is required.
- Deleting an upload removes its file and catalog entry; the primary catalogue is unaffected.

### Downloads

- `/api/download/info` resolves through the same priority chain and only reports `available: true` when a registered file exists.
- On Node hosts with FFmpeg the download is prepared server-side (watermarked MP4, progress via `/api/download/job`). On serverless hosts (and for remote primary sources anywhere) the panel reports `direct: true` and `/api/download/file` streams the allow-listed file (or Blob file) as an attachment, enforcing `J4_MAX_DOWNLOAD_BYTES`.
- Files > `J4_MAX_DOWNLOAD_BYTES` are rejected with `413` and a clear message.

## Option A — Render (Blueprint)

`render.yaml` defines a Docker web service with a 1 GB persistent disk mounted at `/app/public/media`, the health check at `/api/health`, and the required variables.

1. Push the repository to GitHub/GitLab.
2. In Render choose **New → Blueprint** and select the repo.
3. Set the secret values when prompted:
   - `TMDB_READ_ACCESS_TOKEN` – TMDB v4 read access token.
   - `J4_ADMIN_UPLOAD_TOKEN` – at least 8 characters; use 24+ random characters (`openssl rand -base64 32`) on any public server.
   - `DOWNLOAD_ALLOWED_HOSTS` – optional allow-list for remote direct files.
4. Deploy. `J4_MEDIA_DIR=/app/public/media` and `J4_CATALOG_PATH=/app/public/media/catalog.json` keep the registry and uploaded files on the persistent disk.
5. Open `https://<service>.onrender.com/api/health` and confirm `status: "ok"` (with TMDB and admin token configured) and `ffmpegAvailable` / `ffprobeAvailable` both `true`.

Use a **Standard** instance or larger: Free instances have no persistent disk and spin down.

## Option B — Docker (any VPS with a disk)

```bash
docker build -t j4-movies .
docker run -d --name j4-movies \
  -p 3000:3000 \
  -v j4-media:/app/public/media \
  -e TMDB_READ_ACCESS_TOKEN=... \
  -e J4_ADMIN_UPLOAD_TOKEN=... \
  -e J4_MEDIA_DIR=/app/public/media \
  -e J4_CATALOG_PATH=/app/public/media/catalog.json \
  -e J4_WATCH_REGION=NG \
  -e DOWNLOAD_ALLOWED_HOSTS=cdn.your-provider.example \
  j4-movies
```

The image installs `ffmpeg` (which provides `ffmpeg` and `ffprobe`), builds once and runs `next start`.

If you put nginx in front, set `client_max_body_size` above `J4_MAX_UPLOAD_BYTES` (for example `client_max_body_size 1g;`), forward `X-Forwarded-Proto`, and disable proxy buffering for `/api/media/` and `/api/download/job` so Range requests and streamed responses pass through.

## Option C — Vercel with Vercel Blob storage

1. Import the repository in Vercel (framework preset: Next.js; build `pnpm build`; install `pnpm install --frozen-lockfile`).
2. In the project's **Storage** tab, create/connect a **Blob** store for all environments. This adds `BLOB_READ_WRITE_TOKEN`; the store must be a **public** store (the app writes media with `access: 'public'`).
3. Add `TMDB_READ_ACCESS_TOKEN` and `J4_ADMIN_UPLOAD_TOKEN` (24+ random characters), and optionally `J4_WATCH_REGION`, `DOWNLOAD_ALLOWED_HOSTS`, `J4_MAX_UPLOAD_BYTES`.
4. Configure the **primary** authorised media sources (see "Media sources" below) — either `J4_PRIMARY_SOURCES_URL` or the committed `content/primary-sources.json` — and list the file hosts in `DOWNLOAD_ALLOWED_HOSTS`.
5. Deploy, then sign in at `/admin`. Uploads are only needed for titles missing from the primary catalogue. Large files upload directly to Blob; the source appears under "Registered sources" as `blob storage: j4/media/...`.
6. Check `GET /api/health`: `mediaBackend` should be `blob`, `blobStorageConfigured: true`, `mediaManagementAvailable: true`. FFmpeg downloads remain unavailable (`downloadProcessingAvailable: false`).

If no Blob store is connected, the app still serves the TMDB catalogue, but `/admin` reports that media management is unavailable and the API returns `501` for registration/downloads. To get FFmpeg "Prepare MP4" downloads, run the media side on a Node host (Option A/B) — Blob-backed entries registered on Vercel are readable there too when the same `BLOB_READ_WRITE_TOKEN` is present.

## Build and run locally in production mode

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm start            # PORT defaults to 3000; set PORT to change it
```

`next build` downloads the Manrope and Bodoni Moda fonts for self-hosting, so the build machine needs outbound HTTPS to Google Fonts. The runtime does not need it.

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `TMDB_READ_ACCESS_TOKEN` | Yes for catalogue | Server-side only |
| `TMDB_API_KEY` | Alternative to above | |
| `J4_WATCH_REGION` | No | Default `NG` |
| `J4_ADMIN_UPLOAD_TOKEN` | Yes for admin/media | ≥ 8 characters (24+ recommended; flagged when short); signs session cookies |
| `DOWNLOAD_ALLOWED_HOSTS` | Strongly recommended | Comma-separated hostnames (subdomains accepted) allowed for primary manifest URLs, approved direct upload links and poster URLs |
| `J4_PRIMARY_SOURCES_URL` | Primary catalogue (option 1) | HTTPS JSON manifest of authorised primary sources; cached 5 minutes |
| `J4_PRIMARY_SOURCES_PATH` | Primary catalogue (option 2) | Path to a JSON manifest; defaults to `content/primary-sources.json` |
| `BLOB_READ_WRITE_TOKEN` | For Vercel/Blob storage | Vercel Blob read-write token for a public store; enables Blob uploads, catalog and CDN playback |
| `J4_MEDIA_STORAGE` | No | `blob` or `local`; defaults to `blob` when `BLOB_READ_WRITE_TOKEN` is set, otherwise `local` disk storage |
| `J4_MEDIA_DIR` | Recommended on hosts (disk mode) | Absolute path on persistent disk |
| `J4_CATALOG_PATH` | Recommended on hosts (disk mode) | Absolute path on persistent disk |
| `J4_MAX_UPLOAD_BYTES` | No | Default `800000000` |
| `J4_MAX_DOWNLOAD_BYTES` | No | Defaults to `J4_MAX_UPLOAD_BYTES` |
| `J4_DOWNLOAD_WATERMARK` | No | `1` default; `0` disables the watermark filter |
| `J4_MAX_CONCURRENT_JOBS` | No | Default `1` |
| `J4_JOB_TTL_MS` | No | Default `7200000` |

## Background processing notes

- Downloads are processed inside the Node server process (no external queue). Run **one** instance per media directory; the queue, catalog lock and logout revocation are process-local.
- FFmpeg and FFprobe must be installed. `/api/health` reports both.
- `public/watermark.png` must exist when watermarking is enabled (`J4_DOWNLOAD_WATERMARK` ≠ `0`); a missing file fails the job with a clear message rather than silently producing an unwatermarked file.
- Prepared files and temporary inputs live in the system temp directory and are removed on cancel, failure, expiry (`J4_JOB_TTL_MS`) and server restart (temp files are orphaned on hard crashes; prune the temp directory if you force-kill the process during a job).
- Upload temp files are written next to their final name with an `.uploading` suffix and removed on any failure.

## Backups and upgrades

- Disk mode: back up `J4_CATALOG_PATH` together with `J4_MEDIA_DIR`; the catalog references files by `/media/<name>`.
- Blob mode: the catalog is the newest `j4/catalog/*.json` object in the Blob store (older versions are pruned on each write) and media lives under `j4/media/`. Version the store or keep the Vercel Blob backups you need; removing a source deletes its Blob file.
- Only one admin should manage sources at a time: catalog writes are serialised per server process, which is sufficient for a single-instance Node host but not a lock across several serverless instances.
- After pulling new code: `pnpm install --frozen-lockfile && pnpm build`, then restart the service.
- Check `GET /api/health` after every deploy: `status` should be `ok`; `checks` lists each dependency.
