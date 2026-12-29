# J4 MOVIES authorised direct-download engine

The download endpoint streams a direct, rights-cleared video file to the visitor. It does not scrape embed pages, extract protected streams, bypass DRM/paywalls/logins, or defeat provider restrictions.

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

Alternatively, put a rights-cleared video file in `public/media/` and set `src` to `/media/my-film.mp4`. Local media paths are constrained to that directory. Do not use streaming-page, iframe, login, or DRM-protected URLs.

## Download behaviour

- Streams the video rather than buffering the whole file in server memory.
- Supports single byte-range requests for local files and forwards range requests to the authorised origin.
- Uses the browser's native download manager on browsers such as Android Chrome that do not support the Save File Picker.
- Uses a streamed save picker with progress where the browser supports it.
- The server must remain running and the origin must permit the server to fetch the file. Range/resume behaviour depends on origin support.

## Important limitation

No application can guarantee a 100% successful download for every movie, phone, browser, host, network, or source. The catalogue included in this ZIP is empty, so add direct video files that you own or are licensed to distribute and configure the allowed hostnames before testing. TMDB IDs provide movie metadata only; TMDB does not provide downloadable movie files.

## Run your own J4 MOVIES file server

This project can store rights-cleared movie files on its own server disk; it does not need an external movie CDN. Set `J4_ADMIN_UPLOAD_TOKEN` to a long random secret in the deployment environment. Keep it private. Optional `J4_MAX_UPLOAD_BYTES` sets the upload cap (default 20 GiB). Then open `/admin`, enter the token and movie metadata, and upload an MP4, M4V, WebM, or MOV file. The upload is streamed to `public/media/` and registered in `content/catalog.json`; visitors can then download it from the movie page. Use a numeric movie ID matching the catalogue/TMDB ID used by the site.

**Deployment requirement:** the Node server must have a writable, persistent disk and must allow request bodies at least as large as your movie files. On Render, attach a persistent disk and mount it at the app's working directory (or adapt the media path to the disk mount) and configure the service's upload/body limits. Ephemeral/serverless filesystems will lose uploaded movies on restart/redeploy and are not suitable as the movie store. Back up `public/media/` and `content/catalog.json` together. The admin upload page is protected by the server-side token; never put that token in public source code or commit `.env.local`.

This is a self-hosted file origin, not a source of commercial movie content. Upload only files you own or are licensed to distribute. No DRM, paywall, login, or streaming-provider restrictions are bypassed.
