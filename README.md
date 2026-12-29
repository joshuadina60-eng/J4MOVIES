# J4 MOVIES

J4 MOVIES is a Next.js film catalog with search, film details, a public JSON API, and an embedded player.

## Local setup

1. Install Node.js 20.9 or newer and pnpm 12.
2. Copy `.env.example` to `.env.local`.
3. Add a TMDB Read Access Token to `TMDB_READ_ACCESS_TOKEN` (or use `TMDB_API_KEY`).
4. Run `pnpm install --frozen-lockfile`, then `pnpm dev`.

The TMDB credential is read only by server routes and must not use a `NEXT_PUBLIC_` prefix.

## Playback

The player resolves a TMDB movie ID through the configured SuperEmbed endpoint in `app/api/player/[id]/route.ts`. Playback availability depends on that external service and the sources it returns; verify you have the rights to distribute any content made available through it.

## Deploying to Vercel

Import this repository as a Next.js project in Vercel. Add `TMDB_READ_ACCESS_TOKEN` (or `TMDB_API_KEY`) under the project’s Environment Variables, then deploy or redeploy. Keep credentials in the hosting provider’s secret settings, not in Git.
