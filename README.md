# J4 MOVIES

Classic dark cinema-style movie discovery and playback website built with Next.js.

## Setup

1. Install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `TMDB_READ_ACCESS_TOKEN` for catalogue data.
4. Run `pnpm dev` locally or deploy using the included `render.yaml`.

## Playback behaviour

The current player API requests a SuperEmbed player page. Embedded pages are cross-origin, so the site cannot control their internal volume, brightness, ads, source menus, or download controls. Fullscreen is provided by the website wrapper. When a provider returns a direct MP4/WebM/MOV URL, the custom HTML5 player enables swipe volume (right side) and brightness (left side), plus a direct download link.

## Authorised direct downloads

See [DOWNLOADS.md](./DOWNLOADS.md) for the direct-file setup. The download API accepts only rights-cleared direct video files on exact HTTPS hostnames listed in `DOWNLOAD_ALLOWED_HOSTS`, or local files under `public/media`. The catalogue is empty by default; add your own authorised movie file sources. Embed/player pages are not downloadable files. The site does not bypass DRM, paywalls, logins, or provider restrictions.

## J4 MOVIES watermark

The logo is not overlaid on normal playback. Burning a small J4 MOVIES logo into a saved video requires processing an authorised direct source file (for example with FFmpeg) before download. That step is not enabled in this package because the current stream provider does not supply a direct file to process.

## Ad blocking limitation

The site removes common first-party ad containers and restricts some popup/navigation behaviour. It cannot reliably remove ads inside cross-origin third-party players or override their access checks. Blocking those from the parent site is prevented by browser same-origin security.

## Self-hosted movie storage and uploads

Configure `J4_ADMIN_UPLOAD_TOKEN` and optionally `J4_MAX_UPLOAD_BYTES` on the server. Open `/admin` to upload rights-cleared MP4/M4V/WebM/MOV files directly to the server. The API streams the upload to `public/media/` and adds it to the movie download catalogue. A writable persistent disk and a deployment request-body limit large enough for the movie are required. See [DOWNLOADS.md](./DOWNLOADS.md) for setup and deployment notes.
