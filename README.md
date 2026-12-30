# J4 MOVIES

A Next.js 16 media catalogue and library application. Metadata comes from the TMDB API; video only ever comes from a server-side library of files that an administrator has registered and confirmed the rights to distribute.

## What the app does

- **Catalogue** – trending, popular, top-rated, now-playing/upcoming movies and trending/popular/on-the-air series from TMDB, with genre and origin-country filters, a paged "All titles" browser, movie detail pages (cast, trailer, legal watch providers) and series detail pages.
- **Search** – combined movie + series search with paging. When an exact query returns nothing, progressively shorter forms of the query are tried and the UI labels the result as "closest matches". Series searches can target one season's episodes via `GET /api/series/:id?season=N`.
- **Episode navigation** – season switcher, episode cards with stills, air date and runtime, previous/next episode links and automatic hand-off to the next season.
- **Playback** – native HTML5 `<video>` player streaming from `GET /api/media/:id` (HTTP Range, 206/416, subtitles served as WebVTT). Video is only served when a rights-cleared source is registered in the library; there is no third-party embed fallback. Unregistered titles return `404`. Playback supports MP4/M4V/WebM/MOV/OGV; FFprobe data tells the UI when a file's codec is not browser-playable.
- **Authorised downloads** – `lib/jobs.ts` runs FFmpeg on the server to produce a watermarked H.264/AAC MP4 (or remux/transcode without the watermark when `J4_DOWNLOAD_WATERMARK=0`). Jobs report phases (downloading → probing → processing → finalizing), retry remote fetches, can be cancelled, are deduplicated per title, and their files are deleted after `J4_JOB_TTL_MS`.
- **Admin panel** (`/admin`) – sign in with the server-side token to get a signed, HttpOnly, SameSite=Strict session cookie (8 h). Register a movie or single TV episode by uploading a file (FFprobe-verified, upload progress via XHR) or by linking an HTTPS direct file on an allow-listed host. List registered sources and remove them (uploaded files are deleted from disk).
- **Operations** – `/api/health` reports runtime, configured credentials and tool availability without leaking secrets.

## Stack

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · SWR · Zod · FFmpeg/FFprobe (system binaries).

## Quick start (Node host with FFmpeg)

Requirements: Node 24+, pnpm 12+, `ffmpeg` and `ffprobe` on `PATH`.

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local        # fill in the values described below
pnpm dev                          # http://localhost:3000
```

1. Set `TMDB_READ_ACCESS_TOKEN` (TMDB v4 read access token) so the catalogue loads.
2. Set `J4_ADMIN_UPLOAD_TOKEN` (minimum 8 characters; 24+ random characters from `openssl rand -base64 32` is recommended).
3. Open `/admin`, sign in, and register a file you own or are allowed to distribute.
4. Open the title's page and press **Watch**.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Development server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Unit tests (`node --test`, 21 tests) |

## Environment variables

All variables are server-side only. Never prefix them with `NEXT_PUBLIC_`.

| Name | Required | Purpose |
| --- | --- | --- |
| `TMDB_READ_ACCESS_TOKEN` | Yes (catalogue) | TMDB v4 bearer token |
| `TMDB_API_KEY` | No | Alternative to the bearer token |
| `J4_WATCH_REGION` | No | Two-letter region for TMDB watch providers (default `NG`) |
| `J4_ADMIN_UPLOAD_TOKEN` | Yes (admin/media) | Admin token, ≥ 8 characters (24+ recommended and flagged in `/admin` when shorter); also the session signing key |
| `DOWNLOAD_ALLOWED_HOSTS` | No | Comma-separated hostnames allowed as remote media sources |
| `J4_MEDIA_DIR` | No | Media directory (default `public/media`) |
| `J4_CATALOG_PATH` | No | JSON source registry (default `content/catalog.json`) |
| `J4_MAX_UPLOAD_BYTES` | No | Upload limit (default 800 MB) |
| `J4_MAX_DOWNLOAD_BYTES` | No | Source size limit for prepared downloads (default 800 MB) |
| `J4_DOWNLOAD_WATERMARK` | No | `1` (default) watermark + H.264/AAC; `0` remux/transcode without watermark |
| `J4_MAX_CONCURRENT_JOBS` | No | Parallel FFmpeg jobs (default 1) |
| `J4_JOB_TTL_MS` | No | Lifetime of a prepared download (default 2 h) |

## Project structure

```
app/api/movies, series, search, genres, countries   TMDB catalogue proxy (Zod-validated)
app/api/series/[id]                                 Series detail + ?season=N episodes
app/api/player/[id]                                 Library-only playback descriptor
app/api/media/[id]                                  Local/remote Range streaming + VTT subtitles
app/api/download/*                                  Info, job create/poll/cancel, file delivery
app/api/admin/session, sources, upload              Admin auth + source management
lib/media-rules.ts                                  Pure validation/streaming rules (unit tested)
lib/catalog.ts                                      Validated JSON source registry
lib/jobs.ts                                         FFmpeg download queue
lib/tmdb.ts                                         TMDB client
components/                                         UI (player, download panel, admin, rails…)
tests/                                              node:test unit tests
```

## Security model

- Media sources are validated twice: when written to the registry and when read (`lib/media-rules.ts`). Local files must resolve inside the media root; remote files must be HTTPS on `DOWNLOAD_ALLOWED_HOSTS`.
- Admin routes accept `Authorization: Bearer <token>` or the signed session cookie. Cookie-authenticated mutations must be same-origin (CSRF check). Failed sign-ins are rate limited.
- Secrets are only read from `process.env` on the server. The admin token is never sent to the browser after sign-in (it is exchanged for the HttpOnly cookie).
- The global admin token is compared in constant time; sessions are HMAC-signed with expiry. Logout revokes the token in-process.
- Content-Security-Policy and companion headers are set in `next.config.mjs`; only `image.tmdb.org` images and `youtube-nocookie.com` trailer frames are permitted.

## Known limitations

- On Vercel, connect a public **Vercel Blob** store (`BLOB_READ_WRITE_TOKEN`): admin uploads go straight from the browser to Blob, sources are registered in a Blob-hosted catalog, and playback streams from the Blob CDN. FFmpeg "Prepare MP4" downloads still need a persistent Node server with disk access and FFmpeg. Without Blob, serverless deployments are catalogue-only (`501` for media management). See [DEPLOYMENT.md](DEPLOYMENT.md).
- The job queue and catalog lock are in-process: run one app instance for media management.
- "My List" is stored in the browser (`localStorage`) because it is a device-local bookmark list without user accounts.
- TMDB regions for watch providers are a single configured region.

Test results and verification notes are in [TESTING.md](TESTING.md).
