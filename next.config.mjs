/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production'

const contentSecurityPolicy = [
  "default-src 'self'",
  // React's dev overlay needs eval() to rebuild cross-environment call stacks; production stays strict.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // Library posters are streamed through /api/poster/[id], so only TMDB images are remote.
  "img-src 'self' data: blob: https://image.tmdb.org",
  // Browser uploads go straight to the Vercel Blob API (vercel.com/api/blob); playback streams from the public Blob CDN.
  "connect-src 'self' https://vercel.com https://blob.vercel-storage.com https://*.blob.vercel-storage.com",
  "media-src 'self' blob: https://*.public.blob.vercel-storage.com",
  "frame-src https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

const nextConfig = {
  poweredByHeader: false,
  // The source manifests and operator-bundled /media files are read from the
  // filesystem at runtime, so the serverless bundles must carry them too.
  outputFileTracingIncludes: {
    '/api/player/[id]': ['./content/primary-sources.json', './content/catalog.json'],
    '/api/media/[id]': ['./content/primary-sources.json', './content/catalog.json', './public/media/**/*'],
    '/api/download/info': ['./content/primary-sources.json', './content/catalog.json', './public/media/**/*'],
    '/api/download/file': ['./content/primary-sources.json', './content/catalog.json', './public/media/**/*'],
    '/api/download/job': ['./content/primary-sources.json', './content/catalog.json', './public/media/**/*'],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'image.tmdb.org',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        ],
      },
    ]
  },
}

export default nextConfig
