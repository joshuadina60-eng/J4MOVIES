import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CUSTOM_MOVIE_ID_BASE,
  isCustomMovieId,
  isValidBlobPosterPathname,
  normalizeVtt,
  pickSource,
  validateCatalogEntry,
  validateCatalogMeta,
  validatePosterUrl,
  validatePrimaryEntry,
  validateSubtitleTrack,
  type CatalogSource,
} from '../lib/media-rules.ts'

const HOSTS = ['cdn.licensed-partner.test']
const SRC = 'https://cdn.licensed-partner.test/movies/example.mp4'

function entry(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Example Film',
    year: 2023,
    rights: 'Licensed direct file, agreement ref TEST-1.',
    src: SRC,
    ...overrides,
  }
}

const remoteSource = validateCatalogEntry(entry(), HOSTS) as CatalogSource
const uploadSource: CatalogSource = {
  title: 'Example Film',
  year: 2023,
  rights: 'Uploaded by admin, owned copy.',
  src: 'https://store1.public.blob.vercel-storage.com/j4/media/m-697843-abc.mp4',
  blob: {
    pathname: 'j4/media/m-697843-abc.mp4',
    url: 'https://store1.public.blob.vercel-storage.com/j4/media/m-697843-abc.mp4',
  },
}

test('pickSource returns the primary source when both registries carry the key', () => {
  const picked = pickSource({ '697843': remoteSource }, { '697843': uploadSource }, '697843')
  assert.ok(picked)
  assert.equal(picked.origin, 'primary')
  assert.equal(picked.source.src, SRC)
})

test('pickSource falls back to an admin upload only when the primary registry is missing the key', () => {
  const picked = pickSource({}, { '697843': uploadSource }, '697843')
  assert.ok(picked)
  assert.equal(picked.origin, 'upload')
  assert.equal(picked.source, uploadSource)
})

test('pickSource returns null when neither registry has the key and for invalid keys', () => {
  assert.equal(pickSource({}, {}, '697843'), null)
  assert.equal(pickSource(null, null, '697843'), null)
  assert.equal(pickSource({ '697843': remoteSource }, {}, 'not-a-key'), null)
  // Prototype keys must never resolve a source.
  assert.equal(pickSource({ '697843': remoteSource }, {}, 'constructor'), null)
})

test('primary entries accept HTTPS files on allowed hosts and bundled /media files', () => {
  assert.ok(validatePrimaryEntry(entry(), HOSTS))
  assert.equal(validatePrimaryEntry(entry({ src: 'https://evil.example/movies/x.mp4' }), HOSTS), null)
  assert.equal(validatePrimaryEntry(entry({ src: 'http://cdn.licensed-partner.test/x.mp4' }), HOSTS), null)
  // Blob records are admin-upload territory, not primary entries.
  assert.equal(validatePrimaryEntry({ ...entry(), blob: uploadSource.blob }, HOSTS), null)
  // Operator-bundled files under public/media are allowed; traversal and non-video paths are not.
  const bundled = validatePrimaryEntry(entry({ src: '/media/extraction-2-test-source.mp4' }), HOSTS)
  assert.ok(bundled)
  assert.equal(bundled?.src, '/media/extraction-2-test-source.mp4')
  assert.equal(validatePrimaryEntry(entry({ src: '/media/../secret.mp4' }), HOSTS), null)
  assert.equal(validatePrimaryEntry(entry({ src: '/media/notes.txt' }), HOSTS), null)
})

test('the bundled primary manifest is valid and maps Extraction 2 to the authorised test asset', async () => {
  const { readFile } = await import('node:fs/promises')
  const manifest = JSON.parse(
    await readFile(new URL('../content/primary-sources.json', import.meta.url), 'utf8'),
  ) as Record<string, unknown>
  for (const value of Object.values(manifest)) assert.ok(validatePrimaryEntry(value, HOSTS))
  const extraction2 = validatePrimaryEntry(manifest['697843'], HOSTS)
  assert.ok(extraction2)
  assert.equal(extraction2.src, '/media/extraction-2-test-source.mp4')
  assert.ok(
    extraction2.subtitles?.some(
      (track) => track.lang === 'en' && track.src === '/media/extraction-2-test-source.en.vtt',
    ),
  )
})

test('primary entries do not carry admin-upload metadata', () => {
  const parsed = validatePrimaryEntry(entry({ meta: { description: 'x', custom: true } }), HOSTS)
  assert.ok(parsed)
  assert.equal(parsed.meta, undefined)
})

test('subtitle tracks accept inline WebVTT text and normalise SRT', () => {
  const vtt = validateSubtitleTrack({ label: 'English', lang: 'en', vtt: 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHi\n' }, HOSTS)
  assert.ok(vtt?.vtt?.startsWith('WEBVTT'))
  assert.equal(vtt?.src, undefined)

  const fromSrt = normalizeVtt('1\n00:00:01,000 --> 00:00:02,000\nHello\n')
  assert.ok(fromSrt?.startsWith('WEBVTT'))
  assert.ok(fromSrt?.includes('00:00:01.000 --> 00:00:02.000'))

  assert.equal(validateSubtitleTrack({ label: 'Bad', lang: 'english', vtt: 'WEBVTT\n' }, HOSTS), null)
  assert.equal(normalizeVtt('not a subtitle at all'), null)
  assert.equal(normalizeVtt(''), null)
})

test('poster URLs are limited to uploaded Blob posters or approved HTTPS image hosts', () => {
  const blobPoster = 'https://store1.public.blob.vercel-storage.com/j4/posters/poster-123.jpg'
  assert.equal(validatePosterUrl(blobPoster, HOSTS), blobPoster)
  assert.equal(validatePosterUrl('https://store1.public.blob.vercel-storage.com/j4/media/x.jpg', HOSTS), null)
  assert.equal(validatePosterUrl('https://cdn.licensed-partner.test/poster.webp', HOSTS), 'https://cdn.licensed-partner.test/poster.webp')
  assert.equal(validatePosterUrl('https://cdn.licensed-partner.test/poster.svg', HOSTS), null)
  assert.equal(validatePosterUrl('https://evil.example/poster.jpg', HOSTS), null)
  assert.equal(isValidBlobPosterPathname('j4/posters/poster-123.jpg'), true)
  assert.equal(isValidBlobPosterPathname('j4/posters/../secret.jpg'), false)
})

test('admin-upload metadata survives catalogue validation', () => {
  const meta = validateCatalogMeta(
    { description: ' A missing film. ', poster: 'https://cdn.licensed-partner.test/poster.jpg', custom: true, addedAt: '2026-01-02T03:04:05.000Z' },
    HOSTS,
  )
  assert.deepEqual(meta, {
    description: 'A missing film.',
    poster: 'https://cdn.licensed-partner.test/poster.jpg',
    custom: true,
    addedAt: '2026-01-02T03:04:05.000Z',
  })
  const stored = validateCatalogEntry(
    entry({
      src: uploadSource.src,
      blob: uploadSource.blob,
      subtitles: [{ label: 'English', lang: 'en', vtt: 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHi\n' }],
      meta,
    }),
    HOSTS,
  )
  assert.equal(stored?.meta?.custom, true)
  assert.equal(stored?.subtitles?.[0]?.vtt?.startsWith('WEBVTT'), true)
})

test('custom library titles use the reserved id range', () => {
  assert.equal(isCustomMovieId(CUSTOM_MOVIE_ID_BASE), true)
  assert.equal(isCustomMovieId(CUSTOM_MOVIE_ID_BASE + 12), true)
  assert.equal(isCustomMovieId(697843), false)
  assert.equal(isCustomMovieId(CUSTOM_MOVIE_ID_BASE - 1), false)
})
