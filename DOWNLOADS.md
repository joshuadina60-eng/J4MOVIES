# J4 MOVIES authorised downloads

Downloads are created from a rights-cleared direct video file configured by an administrator. The server applies the J4 MOVIES watermark with FFmpeg before returning the file. Streaming embeds do not provide a download source. The system does not scrape embed pages, extract protected streams, bypass DRM/paywalls/logins, or defeat provider restrictions.

## Configure a movie file

Add an entry to `content/catalog.json`, keyed by the movie's TMDB ID:

```json
{
  "12345": {
    "title": "My Film",
    "year": 2025,
    "rights": "Owned by J4 MOVIES / licensed for download",
    "src": "https://cdn.your-authorised-provider.example/my-film.mp4"
  }
}
```

The source must be a direct HTTPS video file ending in `.mp4`, `.m4v`, `.webm`, or `.mov`, and the exact hostname must be listed in `DOWNLOAD_ALLOWED_HOSTS`. Set that environment variable to comma-separated hostnames, without `https://` or paths. For example:

`DOWNLOAD_ALLOWED_HOSTS=cdn.your-authorised-provider.example,media.your-authorised-provider.example`

Alternatively, use `/admin` to upload a rights-cleared file after configuring `J4_ADMIN_UPLOAD_TOKEN`. Admin uploads are registered in the persistent catalogue as `/media/...` sources. Local media paths are constrained to the media directory. Do not use streaming-page, iframe, login, or DRM-protected URLs.

## Download behaviour (one tap, no per-download approval)

- A visitor taps **Download** (movie page, episode player or `/downloads?movie=…`). Nothing else is required from them or from an administrator.
- The server immediately starts scanning the title's registered file with FFprobe, prepares a watermarked H.264/AAC MP4 with FFmpeg, then returns it as an attachment. The browser download starts automatically when the file is ready.
- While this runs the visitor only sees a progress line ("Scanning the movie…", "Preparing your download…"). Internal paths, source hosts and FFmpeg details are not shown in the UI.
- If a browser blocks the automatic save (some mobile browsers do), a **Save file** button appears for a single tap; **Download again** repeats the save without re-processing.
- Admin authorisation is only needed once, to register a rights-cleared source (upload or allow-listed direct URL). It is never requested at download time.
- Direct, unwatermarked downloads are rejected (`?file=1` on the raw download route returns 409).
- Jobs and prepared outputs are held on the running server temporarily; a single-instance Node deployment is required for this in-memory job model.

## What this does not do

J4 MOVIES never scrapes streaming sites, embed pages or video hosts, and never extracts, rips or decrypts protected streams. The scan/prepare step only runs on files already in the J4 MOVIES library: uploads you own or direct files you are licensed to distribute (registered in `/admin` or `content/catalog.json`). Titles without a registered source show "Download unavailable" — there is no fallback that pulls a movie from a third-party site.

## Important limitation

No application can guarantee a 100% successful download for every movie, phone, browser, host, network, or source. The catalogue included in this ZIP is empty, so add direct video files that you own or are licensed to distribute and configure the allowed hostnames before testing. TMDB IDs provide movie metadata only; TMDB does not provide downloadable movie files.

## Run your own J4 MOVIES file server

This project can store rights-cleared movie files on its own server disk; it does not need an external movie CDN. Set `J4_ADMIN_UPLOAD_TOKEN` to a long random secret in the deployment environment. Keep it private. `J4_MAX_UPLOAD_BYTES` sets the upload cap (Render's included configuration sets 800 MB). Then open `/admin`, enter the token and movie metadata, and upload an MP4, M4V, WebM, or MOV file. The upload is streamed to the persistent media directory and registered in the catalogue; visitors can then request a watermarked download from the movie page. Use a numeric movie ID matching the catalogue/TMDB ID used by the site.

**Deployment requirement:** the Node server must have a writable, persistent disk and must allow request bodies at least as large as your movie files. The included Render blueprint attaches a 1 GB disk at `/app/public/media` and limits individual uploads to 800 MB, leaving room for the catalogue and temporary file operations. Persistent disks and the configured standard service may incur hosting charges. Increase the disk/cap only after considering costs and available capacity. Ephemeral/serverless filesystems will lose uploaded movies on restart/redeploy and are not suitable as the movie store. Back up the mounted media directory (including its `catalog.json`). The admin upload page is protected by the server-side token; never put that token in public source code or commit `.env.local`.

This is a self-hosted file origin, not a source of commercial movie content. Upload only files you own or are licensed to distribute. No DRM, paywall, login, or streaming-provider restrictions are bypassed.
