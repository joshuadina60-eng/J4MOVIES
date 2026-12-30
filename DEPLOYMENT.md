# Deployment

J4 MOVIES has two runtime profiles. Both render the catalogue; only a persistent Node host can also store media, stream it and run FFmpeg jobs.

| Capability | Node host (Render / Docker / VPS) | Vercel / serverless |
| --- | --- | --- |
| TMDB catalogue, search, detail pages | Yes | Yes |
| Admin sign-in, source list | Yes | Yes |
| Upload / link registration, source removal | Yes | No (`501` with explanation) |
| Playback of registered local files | Yes | No (no persistent disk) |
| FFmpeg "Prepare MP4" downloads | Yes | No (`501` with explanation) |
| `/api/health` media checks | Yes | Reports `mediaManagementAvailable: false` |

The serverless limits are platform constraints, not configuration: Vercel functions have an ephemeral `/tmp`, a read-only bundle, short request lifetimes and no FFmpeg binary, so large uploads, Range streaming from disk and multi-minute transcodes cannot run there. The app detects `VERCEL=1` / AWS Lambda and disables those routes explicitly instead of crashing.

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

## Option C — Vercel (catalogue-only)

1. Import the repository in Vercel (framework preset: Next.js; build `pnpm build`; install `pnpm install --frozen-lockfile`).
2. Add `TMDB_READ_ACCESS_TOKEN` (and optionally `J4_WATCH_REGION`, `J4_ADMIN_UPLOAD_TOKEN`).
3. Deploy. The catalogue, search and detail pages work; `/admin` shows that media management is unavailable in serverless mode and the API returns `501` for registration/downloads.

If you later want playback and downloads on a Vercel domain, run the media side on a Node host (Option A/B) and treat that host as the streaming origin — the generated `/api/media/:id` URLs are relative to the app that serves them.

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
| `DOWNLOAD_ALLOWED_HOSTS` | No | Comma-separated hostnames; subdomains are accepted |
| `J4_MEDIA_DIR` | Recommended on hosts | Absolute path on persistent disk |
| `J4_CATALOG_PATH` | Recommended on hosts | Absolute path on persistent disk |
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

- Back up `J4_CATALOG_PATH` together with `J4_MEDIA_DIR`; the catalog references files by `/media/<name>`.
- After pulling new code: `pnpm install --frozen-lockfile && pnpm build`, then restart the service.
- Check `GET /api/health` after every deploy: `status` should be `ok`; `checks` lists each dependency.
