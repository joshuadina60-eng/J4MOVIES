# J4 MOVIES

Movie discovery and playback built with Next.js.

## Deploy

The included Render blueprint runs the app with FFmpeg and a persistent 1 GB disk for authorised media. Uploads are limited to 800 MB per file. Persistent disk and service charges may apply.

1. Deploy this repository on Render using `render.yaml`.
2. Set `TMDB_READ_ACCESS_TOKEN` to your TMDB Read Access Token (preferred), or set `TMDB_API_KEY` as the API-key fallback. Keep credentials in the hosting provider secret/environment settings; never commit them to the repository or ZIP.
3. Set a strong `J4_ADMIN_UPLOAD_TOKEN`.
4. Optionally set `DOWNLOAD_ALLOWED_HOSTS` for approved direct video hosts. 5. Confirm `/api/health` reports the required server checks as ready before testing downloads.

## Admin

Visit `/admin` and enter the server-side admin token to upload rights-cleared video files or register an approved HTTPS direct-video URL. Direct URLs must use an exact hostname in `DOWNLOAD_ALLOWED_HOSTS`, point to an MP4/M4V/WebM/MOV file, and are fetched without following redirects. The admin must explicitly confirm distribution rights. Movies and individual TV episodes with authorised direct video sources can be played from the J4 library or downloaded. Downloads are watermarked by default; set `J4_DOWNLOAD_WATERMARK=0` to use stream-copy/remux when compatible.

The download catalogue is stored beside media on the persistent disk. Back up that disk regularly. Increase its capacity before adding more files.

## Discovery features

- `/my-list` stores bookmarked titles in the current browser on the current device.
- New Releases links to the upcoming movie rail.
- Anime discovery separates Japanese animation films from anime series using TMDB discover endpoints.
- Movie detail pages can show official YouTube trailers and TMDB legal availability links for Nigeria when TMDB returns them.

## Local development

Install with `pnpm install`, copy `.env.example` to `.env.local`, then run `pnpm dev`. Run `pnpm typecheck` and `pnpm build` before deployment, and `pnpm start` to run the production build. Production downloads require FFmpeg and FFprobe on the server.

Upload and download only files you own or are licensed to distribute.

## Authorised Smart Downloads

The player now includes a Smart Download panel tied to the same trusted TMDB movie ID or TV series ID plus season/episode currently shown by the player. The browser never submits a source URL. The server resolves a source only from `content/catalog.json` and requires non-empty administrator-entered rights notes, a local `/media/` file or an HTTPS direct-file URL whose hostname is in `DOWNLOAD_ALLOWED_HOSTS`. External iframe playback sources (including the configured Binge embed) are not downloadable through this feature; playback availability is not download permission.

Movie entries use the numeric movie ID as the key. Episode entries use the collision-safe key `tv:<tmdb-series-id>:<season-number>:<episode-number>`. Example structure (replace values with sources you are authorised to distribute):

```json
{
  "603": { "title": "Example Film", "year": 2026, "rights": "Owned/licensed for distribution; permission recorded by administrator", "src": "/media/example-film.mp4" },
  "tv:1418:1:1": { "title": "Example Series S01E01", "year": 2026, "rights": "Owned/licensed for distribution; permission recorded by administrator", "src": "/media/example-episode.mp4" }
}
```

The server uses FFprobe for local source metadata and validates output with FFprobe before marking a job ready. `J4_DOWNLOAD_WATERMARK=1` (default) keeps the watermark/transcode path. Set it to `0` to use FFmpeg stream-copy/remux where compatible, without watermarking. Output is MP4; unsupported stream/container combinations can fail rather than silently claiming compatibility. Remote allow-listed direct files can be processed, but their source metadata/size is not reported in the availability panel before processing. HLS playlists and third-party iframe streams are deliberately not fetched or converted.


## Search all titles

The `/search` page defaults to **All Titles**, querying TMDB movie and TV search endpoints in parallel and combining results by media type, popularity and rating. Use the Movies or Series & anime filters to narrow results. TMDB credentials are required for live search.

## Authorised TV episode sources

The admin panel can register an authorised movie file or a specific TV episode. For TV, enter the TMDB series ID, season number and episode number. The catalogue key is `tv:<seriesId>:<season>:<episode>`; movie keys remain the movie ID. Uploads and direct-file registrations require `J4_ADMIN_UPLOAD_TOKEN`, an explicit rights confirmation, and configured host allowlisting for remote files. Local uploaded episode files are streamed through the server's episode-aware media route.

The external iframe player is not treated as a downloadable source. Only entries in `content/catalog.json` that pass the server's rights and source validation can be downloaded.

- GET /api/health reports server configuration and media-tool availability.

## TMDB credentials and download readiness

TMDB credentials provide metadata and discovery only; they do not grant rights to movie files or provide a downloadable movie stream. Configure `TMDB_READ_ACCESS_TOKEN` in the hosting provider environment (preferred; Bearer token) or `TMDB_API_KEY` (fallback). Do not put either secret in source control or a distributable ZIP. To make a title downloadable, an administrator must upload a rights-cleared file or register a direct HTTPS video file on a hostname listed in `DOWNLOAD_ALLOWED_HOSTS`. The health endpoint checks TMDB configuration, admin-token configuration, media-directory write access, FFmpeg and FFprobe availability.
