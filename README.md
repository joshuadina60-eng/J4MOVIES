# J4 MOVIES

J4 MOVIES is a Next.js film catalog with search, film details, and an embedded player. Server-side routes provide the catalog data used by the site.

## Local setup

1. Install Node.js 20.9 or newer and pnpm 12.
2. Copy `.env.example` to `.env.local`.
3. Add a TMDB Read Access Token to `TMDB_READ_ACCESS_TOKEN` (or use `TMDB_API_KEY`).
4. Run `pnpm install --frozen-lockfile`, then `pnpm dev`.

The TMDB credential is read only by server routes and must not use a `NEXT_PUBLIC_` prefix.

## Playback

The player resolves a TMDB movie ID through the configured SuperEmbed endpoint in `app/api/player/[id]/route.ts`. Playback depends on that external service being reachable and returning a supported stream. Provider menus, ads, and security challenges remain controlled by the provider; this app does not hide or bypass them. Only distribute or stream media you are authorized to use.

## Deploying to Render

Create a new Blueprint in Render and select this repository. The included `render.yaml` defines a free Node web service and prompts for `TMDB_READ_ACCESS_TOKEN`; enter it in Render’s secret prompt, not in Git. After the Blueprint is created, Render builds and deploys the `main` branch automatically. The free plan may spin down when idle, so the first request after inactivity can be slower.
