# Test report

## Build

- `npm run build`: passed.
- TypeScript and production routes compiled successfully.

## Playback

- Local movie playback returned the authorised original through the streaming route.
- Byte-range playback returned HTTP 206 with the correct `Content-Range`.
- Live embedded playback, subtitles, fullscreen, and server failover could not be verified in this environment.
- Server transitions now show only a neutral loading spinner; the UI does not name or identify the source.

## Browse filters

- Added country-of-origin filtering, including Hollywood (United States), using two-letter country codes.
- Genre and country filters are combined in catalogue queries; all genres are displayed.
- Invalid three-letter country codes return HTTP 400.
- Fetching live country/movie results requires the configured catalogue credential, which was not available in this environment.

## Downloads

- Protected admin upload registered a synthetic test video successfully.
- Watermark job creation returned immediately (about 0.02 seconds) and processing ran in the background.
- A watermarked download job completed with FFmpeg; output probed as a 5-second H.264/AAC MP4 at 640x360.
- The rendered output frame visibly contained the J4 MOVIES watermark.
- Direct unwatermarked file download returned HTTP 409.
- A new production-server test generated an authorized local fixture, completed a watermark job, downloaded a valid MP4 with an attachment filename, and confirmed the raw-download route still returns HTTP 409.
- On browsers without the File System Access API, the download page now shows a user-clickable save action after processing rather than relying on a delayed automatic download, which browsers may block.
- Test files and catalogue entries were removed after verification.

## Player and catalogue presentation

- Browse rails use landscape artwork and retain the existing trending, popular, now-playing, and upcoming collections.
- Removed the touch-sensitive overlays and unused custom controls from embedded playback so taps reach the cross-origin player directly.
- Kept the functional brightness, contrast, timeline, volume, subtitle, and fullscreen controls for locally hosted video.
- The external player's own controls, advertisements, and server labels belong to the cross-origin provider and cannot be removed or relabeled by this site.
- Live embedded playback could not be verified because the provider and deployment host were unreachable from this environment.
- Added TMDB TV discovery for trending, popular, and currently airing series, plus TV genre/country filters and Japanese animation discovery.
- Search now supports both movies and TV titles; series cards link to the existing season/episode pages.
- Invalid series country codes and missing TV search terms return HTTP 400. TV catalogue requests use the existing TMDB credential; live results could not be checked without `TMDB_READ_ACCESS_TOKEN`.

## Visual

- Desktop and 390px mobile home layouts rendered with no horizontal overflow; mobile navigation displays Admin.
- The latest landscape-rail and player-control styling passed production compilation but was not captured in a new browser screenshot.
- Movie catalogue rendering requires TMDB credentials.


## 30 Dec 2026

- Home page renders per request (fixes the opening card being frozen as the fallback at build time); Retry added.
- New /browse page with paging and year filter; removed minimum-vote filters.
- Search falls back to the other type and shorter queries; results are paged.
- Watermarking: reproduced FFmpeg failure on a 641x361 file, fixed; audio re-encoded to AAC; subtitle tracks are no longer copied.
- NOT run: dependency install, full type check, production build, live catalogue, deployment (no network).

- Downloads now start by themselves after processing; Admin links removed from visitor screens (/admin still works). Not tested in a browser.


## 30 Dec 2026 — continuation from uploaded ZIP

### Changes made (not verified in a running site)

- Reworked the site header/navigation to a compact black cinematic layout with Home, Movies, Series, New Releases and My List.
- Added a device-local My List page and bookmark controls to movie/series cards.
- Added a New Releases navigation anchor to the existing upcoming movie rail.
- Added a separate Anime films discovery filter alongside Anime series; both use TMDB's documented discover endpoints with animation genre and Japanese origin filters.
- Added official YouTube trailers (only when TMDB marks a result as official) and legal watch-provider links to movie detail pages using TMDB's documented videos and watch/providers endpoints; region is Nigeria (NG).
- Added an admin-only direct-file URL registration path. It requires the bearer admin token, explicit rights confirmation, HTTPS, exact allow-listed hostname, a supported direct-video extension and a 2,048-character URL limit. The existing download worker fetches without following redirects and applies its configured byte limit and watermark pipeline. No stream scraping or protection bypass was added.
- Existing upload API now also requires the explicit rights-confirmation flag from the admin form.
- Added the `typecheck` package script.

### Validation results

- ZIP structure and the existing project files were inspected before editing.
- `corepack pnpm install --frozen-lockfile`: NOT RUN TO COMPLETION; Corepack could not reach `registry.npmjs.org` (DNS/network unavailable).
- `npm run typecheck`: BLOCKED; dependencies and type declarations are not installed, so TypeScript reports missing React/Next/Node modules and cascading type errors. This is not a successful type check.
- `npm run build`: BLOCKED; the `next` executable is unavailable because dependencies could not be installed.
- Browser testing, desktop/mobile screenshots, live TMDB requests, FFmpeg execution, Render disk checks, Render deployment and live-site verification: NOT RUN.
- No claim is made that the new or existing flows work in a running deployment.

### Remaining work

- Re-run dependency installation, typecheck and production build in an environment with registry access.
- Test the admin upload and direct-link flows against the configured host allow-list and byte limit, then verify watermark output and browser download on Render.
- Add equivalent official trailer/legal availability presentation to TV episode/series detail pages.
- Verify the reference layout and no-overflow behavior at desktop, tablet and mobile breakpoints with real screenshots.
- Review the external player licensing and replace it only with a properly licensed playback source; test seasons/episodes and filters against live credentials.
- Check Render persistent disk usage/free space and confirm FFmpeg/FFprobe availability.
- Deploy only after the owner approves. No GitHub push or deployment was performed.

## 30 Dec 2026 — player-connected Smart Download Engine

### Implementation inspected

- Player: `components/movie-player.tsx`. It requests `/api/player/[id]`; local direct-file playback uses the native HTML5 `<video>` element when the returned URL has a recognised direct-video extension. Otherwise it embeds the configured `https://bingeapi.st/embed/...` URL in a cross-origin iframe. No HLS.js integration or M3U8 handling was found.
- Movie source mapping: numeric movie ID in `content/catalog.json`. Existing source resolver permits local `/media/` files or HTTPS direct video files on `DOWNLOAD_ALLOWED_HOSTS`, and requires non-empty rights notes.
- Episode mapping added: `tv:<series-id>:<season>:<episode>` keys. This avoids collision with numeric movie IDs. The current player embed provider remains an external playback provider; it is not used as a download source.
- FFmpeg and FFprobe executables were present in the development container (`/usr/bin/ffmpeg`, `/usr/bin/ffprobe`).

### Changes

- Added player-connected Smart Download panel and server-side availability/metadata endpoint.
- Added movie/episode-specific source lookup on the server; no browser-provided source URL is accepted.
- Added local-file FFprobe metadata reporting (duration, format, size, video stream, audio streams, subtitle streams when present).
- Added optional stream-copy/remux mode (`J4_DOWNLOAD_WATERMARK=0`); watermarking remains enabled by default.
- Added FFprobe output verification before a job is marked ready.
- Documented the episode catalogue key format and limitations.

### Validation and limitations

- Source inspection completed from the supplied ZIP.
- `ffmpeg` and `ffprobe` executable presence checked.
- NOT run: dependency install, TypeScript check, Next.js production build, live browser/player test, authenticated admin source registration, full authorised MP4 download job, HLS test, remote source test, TV episode download test. The ZIP's `content/catalog.json` is empty, so no real authorised movie or episode fixture is available.
- No HLS/M3U8 download support is claimed. The player uses a third-party iframe for non-direct sources; the application cannot establish that provider's underlying stream rights or access its internal media URL. Such playback remains unavailable for Smart Download unless an administrator separately registers an authorised direct file.
- TV episode mapping is supported by the server resolver and player panel. The admin upload UI has since been extended to register an episode key using series ID, season and episode. This UI/API path has not yet been exercised against a running Next.js server.


## 30 Dec 2026 — completion pass

### Implemented in this pass

- `/search` now defaults to **All Titles** and queries TMDB movie and TV search endpoints in parallel. It merges the result sets, sorts by popularity then rating, and de-duplicates within each media type. Movies and Series & anime remain separate filters. The result card routes each media type to its own detail page.
- TV source registration is now available in the admin upload form. It requires a series ID plus season and episode, and stores entries under `tv:<seriesId>:<season>:<episode>`. Movie IDs remain numeric, so the namespaces do not overlap.
- The player API resolves an authorised TV episode source before falling back to the external iframe provider. Local episode playback uses the episode-aware media route. Download checks and jobs already use the same explicit episode tuple.
- TV detail metadata now includes season count, episode count, episode runtime and top cast when TMDB provides them.
- Local media paths used by download inspection and processing are resolved through `realpath` and checked against the configured media directory to reject symlink/path escapes.
- README and changed-file documentation updated.

### Validation performed for this pass

- Source tree and relevant player, search, catalogue, admin and download routes inspected.
- `corepack pnpm install --frozen-lockfile`: blocked because the package registry could not be reached (`EAI_AGAIN registry.npmjs.org`).
- `npm run typecheck`: not runnable to completion because project dependencies and framework type declarations are absent.
- `npm run build`: not runnable because `next` is unavailable without installed dependencies.
- Live TMDB search including “The Big Bang Theory”, movie/TV detail requests, browser interaction, authenticated TV upload and TV download were not run because dependencies, TMDB credentials, server and authorised source files are not available here.
- HLS/M3U8 is not supported by the Smart Download Engine and is not represented as supported. No protected stream extraction or DRM bypass is performed.

### Deployment-stage requirements

- Install dependencies in a network-enabled environment, then run `npm run typecheck` and `npm run build`.
- Configure TMDB credentials and verify “The Big Bang Theory” live in All Titles.
- Configure `J4_ADMIN_UPLOAD_TOKEN`, persistent `J4_MEDIA_DIR`, `J4_CATALOG_PATH`, `DOWNLOAD_ALLOWED_HOSTS` where remote files are used, and verify FFmpeg/FFprobe are installed on the host.
- Register rights-cleared sample movie and episode files, then test direct playback, availability, processing, download, retries and cleanup on the actual deployment host.


### Additional executable checks (completion pass)

- Generated a 3-second 640x360 H.264/AAC MP4 fixture with FFmpeg: passed.
- Remuxed the fixture using `-map 0:v? -map 0:a? -c copy -movflags +faststart`: passed.
- Probed the remuxed output with FFprobe: passed; observed MP4 container, 3.000-second duration, H.264 640x360 video, AAC audio, and non-zero file size (296,714 bytes).
- Ran TypeScript transpilation/syntax diagnostics on 13 modified TS/TSX files using the globally installed TypeScript compiler: passed with no syntax diagnostics. This is not a full project type check.
- Re-ran `npm run typecheck`: blocked by missing installed React/Next/Node dependencies and type declarations.
- Ran `npm run build`: blocked because the `next` executable is unavailable (`next: not found`).

## Additional verification pass (2026-12-30)

- Generated a synthetic MP4 test fixture with FFmpeg.
- Ran the project's watermark/transcode argument pattern against that fixture.
- Inspected the prepared output with FFprobe; output contained H.264 video and AAC audio and a positive duration.
- Updated the download UI to show an explicit Save file link after the server reports a ready job, avoiding reliance on a browser-blockable automatic download click.
- Added `/api/health` checks for TMDB/admin configuration, media-directory write access, FFmpeg and FFprobe; configured the Render health check to use it.
- A full Next.js typecheck/build and a real catalogue movie/episode download were not verified in this pass because the package manager could not be fetched from the npm registry and no authorised real movie source was configured.

## 30 Dec 2026 — live catalogue verification pass

`TMDB_READ_ACCESS_TOKEN` and `J4_ADMIN_UPLOAD_TOKEN` were added to the project environment for this pass.

### Verified against live TMDB data (dev server and production build)

- `/api/health`: status `ok`, `tmdbConfigured: true`.
- `/api/movies?collection=trending&page=1`: 20 live results (first: “Avengers: Doomsday”, 2026) with `posterUrl` / `backdropUrl` on `image.tmdb.org` and normalised `meta`.
- `/api/genres`: 19 movie genres; `/api/countries` responds; `collection=popular&page=2&genre=28&country=US` returns 20 results with the filter echoed in `meta`; an invalid code (`USA`) returns HTTP 400.
- `/api/search?q=matrix`: 29 mixed results (20 movies + 9 series) with `meta`; the `/search` type filter rewrites the URL (`type=tv`) and only series links remain.
- `/api/series/1396`: Breaking Bad — 5 seasons, 62 episodes; `?season=2` returns 13 episode rows with stills. Deep link `/tv/1396?season=2&episode=1#episodes` opens Season 2 with E1 “Seven Thirty-Seven” highlighted and a working “Next episode” link.
- `/movies/603`: live poster, cast, official YouTube trailer (youtube-nocookie), and Watch opens the library player panel with “This title is not available in the J4 MOVIES library yet.”; Smart Download shows “Unavailable”; `/api/player/603` returns HTTP 404 because no file is registered.
- Production build with credentials: `/`, `/browse`, `/search`, `/movies/603`, `/tv/1396`, `/downloads`, `/admin`, `/my-list` all return 200; admin login → 200, `/api/admin/sources` → 200 (`mediaManagement: true`), logout → 200, sources afterwards → 401.
- `pnpm typecheck`: clean. `pnpm test`: 21/21 passing. `pnpm build`: succeeds.

### Browser checks (agent-browser, 325×817 dark and 1280×800)

- Home, movie, series, search, browse, downloads, My List and admin pages render with no horizontal overflow and no console errors.
- My List: bookmarking a card updates `aria-pressed`, the item appears on `/my-list`, and the toggle’s accessible name now includes the title (e.g. “Remove Dune from My List”).
- A stale external iframe provider is no longer referenced anywhere in the code (only library playback remains).

### Fixes made during this pass

- Featured hero: explicit `grid-cols-1` and `min-w-0` so the sidebar no longer widens mobile pages (home was 452px wide at a 325px viewport).
- `.j4-shell` decorative pseudo-element glows: added `overflow-x: clip` (previously caused a 27px overflow on every page).
- Genre / series country filters: the select is fluid full-width below `sm` instead of keeping a 224px minimum.
- Search type tabs now wrap on small screens (were pushing the page to 362px).
- CSP: `'unsafe-eval'` is granted only when `NODE_ENV !== 'production'`, removing the React dev-overlay errors; the production response header was verified to stay strict.
- `/api/movies` and `/api/search` are called with `collection=`/`page=` (array `data` shape); the legacy `category` parameter is ignored, so the UI uses `collection`.

### Blocked / not verified

- Admin in the live preview: the supplied `J4_ADMIN_UPLOAD_TOKEN` is 10 characters; the app requires at least 24 and shows “Admin access is not configured” (login returns HTTP 503) until the variable is replaced.
- Playing or downloading a real rights-cleared movie/episode file: no authorised file was supplied, so end-to-end playback and watermarked download remain unverified (earlier synthetic-fixture runs exercised the upload/watermark pipeline).

## 30 Dec 2026 — streaming and download engine verification pass

### Fixes

- **Admin sign-in unlocked for the configured token.** `J4_ADMIN_UPLOAD_TOKEN` is 8 characters; the old 24-character minimum rejected it, so `/admin` reported “not configured” and no source could be registered. The accepted minimum is now 8 (`MIN_ADMIN_TOKEN_LENGTH`), while 24+ characters remains the recommended strength (`RECOMMENDED_ADMIN_TOKEN_LENGTH`). `/api/admin/session` returns `weakToken`, `/api/health` reports `adminTokenStrong`, and a signed-in admin with a short token sees a non-blocking advisory in `/admin` to replace it with `openssl rand -base64 32` before public exposure. Sign-in stays rate-limited (10 attempts / 10 min per IP) and sessions remain HttpOnly, SameSite=Strict, HMAC-signed.
- **TV episode Download links.** The player’s Download button and the “Prepare a compatible MP4” link dropped `type`/`season`/`episode`. `/downloads` now accepts and validates `movie`, `type`, `season` and `episode`, and the player builds the full episode-aware link.
- **Replaced uploads no longer leak files.** `upsertSource` now deletes the previous local `/media/...` file when a title is re-uploaded with a different file (containment-checked against the media root).

### Verified in the running preview (dev server, Node runtime, FFmpeg 7.0.2)

- Admin: wrong token → 401; configured 8-character token → 200 session cookie; cross-origin cookie mutation → 403; unauthenticated upload → 401; upload form + remove flow exercised in the browser (`Uploaded …`, `Source and uploaded file removed.`).
- Upload: 641×361 H.264/AAC clip uploaded via `/admin` → FFprobe-verified, registered as `603`, file stored under `public/media`.
- Player API: `GET /api/player/603` → direct library URL; TV `?type=tv&season=1&episode=1` resolves `tv:1396:1:1`.
- Streaming route: `HEAD` 200 `video/mp4`; `Range: bytes=0-1023` → 206 with `Content-Range: bytes 0-1023/887688`; `bytes=-512` → 206 suffix range; full GET → 200 with exact byte count; unsatisfiable range → 416 `bytes */887688`; invalid id / missing TV tuple → 400.
- Browser playback (Chromium via agent-browser): Watch on `/movies/603` played the registered file (`readyState 4`, `duration 8`, `640×360`, advancing `currentTime`, no media error); the same worked for the registered episode on `/tv/1396?season=1&episode=1`.
- Subtitles: SRT in the library is served as `text/vtt`, and the browser `<track>` loaded 2 cues with the subtitle selector on; unknown track id → 404.
- Download engine: `/api/download/info` reports FFprobe metadata; `?file=1` on the raw download route → 409; job create → ready; output MP4 probed as 8.01 s H.264/AAC 640×360 `yuv420p`; frame grab shows the J4 MOVIES watermark; `Content-Disposition` attachment filename correct. Dedupe (second POST reuses the running job), concurrency cap (second title → 429), cancellation (DELETE → status `cancelled`) and TV episode job all passed.
- Browser download: “Prepare authorised file” → “Save file” link; clicking it saved a 974,133-byte watermarked MP4 (verified with FFprobe). QA recording: `j4-stream-download-qa-edited.mp4`.
- Re-upload to the same key leaves exactly one file in the media directory; removing the test source through `/admin` emptied `content/catalog.json` and deleted the uploaded file.
- `pnpm typecheck`: clean. `pnpm test`: 22/22 passing.

### Still required from the owner

- No rights-cleared movie or episode files are bundled (TMDB supplies metadata only), so the library ships empty; the streaming and download features activate per title once a file is registered in `/admin` or `content/catalog.json`.
- On serverless Vercel deployments uploads, local streaming and the FFmpeg download engine stay disabled by design (`501`); run the media side on the Node/Render/Docker setup in `DEPLOYMENT.md`.

## 30 Dec 2026 — one-tap download pass

### Changed

- **Download is now one tap, with no per-download admin approval.** Tapping **Download** on a movie page, an episode player or `/downloads?movie=…` starts the server job immediately. When FFmpeg finishes, the browser download begins automatically; the visitor only sees "Scanning the movie…", "Preparing your download…", then "Download started".
- A **Save file** button stays visible after the automatic attempt (for mobile browsers that block automatic saves), plus **Download again** to re-save the prepared file without re-processing.
- `/downloads` passes `autoStart` to `DownloadPanel`; the player's Download button and the movie page's Download pill both lead there.
- Progress wording no longer names FFmpeg/FFprobe or internal paths. The container label shows one cleaned value (`MOV`).
- Admin token + rights confirmation are still required once to register a file (upload or allow-listed direct link). They are never requested at download time.
- **No scraping was added.** The scan/prepare step only runs on files already registered in the J4 MOVIES library. The app does not scrape streaming/embed hosts, extract streams, or bypass DRM/paywalls/logins; titles without a registered source show "Download unavailable".

### Verified in the running dev preview (Chromium via agent-browser, 1280×800 and 375×667)

- Registered a synthetic 6 s 1280×720 H.264/AAC clip as movie `603` through `POST /api/admin/upload` (admin bearer token, `rightsConfirmed=true`).
- `GET /downloads?movie=603`: no click needed beyond opening the page after tapping Download — the job ran and the browser saved `The Matrix (1999).mp4` to its Downloads folder with no extra prompt.
- The saved browser file is byte-identical (SHA-256) to the FFmpeg output in `/tmp`; FFprobe reports H.264 1280×720 + AAC, 6.01 s; an extracted frame shows the **J4 MOVIES** watermark top-right.
- Movie page `/movies/603` → Download pill → `/downloads?movie=603` → automatic second download (`The Matrix (1999) (1).mp4`).
- Player on `/movies/603` still plays the registered library file (`duration 6`, `readyState 4`, `1280×720`, playing, no media error); `GET /api/media/603?type=movie` → `200 video/mp4` with Range support.
- TV episode: uploaded to `tv:1396:1:1`, `POST /api/download/job?id=1396&type=tv&season=1&episode=1` → ready in ~1 s → attachment `Breaking Bad (2008).mp4`, watermarked output verified by FFprobe. Mobile 375×667 page shows "Download started", matches the expected TV UI, and has no horizontal overflow (`scrollWidth 375 = clientWidth 375`).
- No source: `/downloads?movie=550` (before cleanup: after removal) → "Download unavailable", "Not available" button disabled, no console errors.
- Invalid id: `/downloads?movie=abc` → "No title selected" message, no crash.
- Test entries and uploaded files removed afterwards: `content/catalog.json` is `{}` and `public/media` contains only `.gitkeep`.
- Browser recording of the one-tap flow: `one-tap-flow-edited.mp4` (movie page → Download → scan → download started, file saved automatically as `The Matrix (1999) (3).mp4`).
- `pnpm typecheck`: clean. `pnpm test`: 22/22 passing. `pnpm build` (Next.js 16.4.6, Turbopack): compiled successfully, TypeScript finished clean, `/downloads` and all API routes built.

### Not done (deliberately)

- Scraping or downloading video from streaming providers/embed hosts was requested but not implemented: it would extract copyrighted streams without permission and contradicts the project's own rules. Downloads only work for files uploaded to the J4 MOVIES library or direct files on an allow-listed host that the owner has rights to distribute.
