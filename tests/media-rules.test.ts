import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assessPlayability,
  ByteRangeError,
  catalogKeyFor,
  extensionOf,
  isAllowedHost,
  isValidBlobVideoPathname,
  isValidCatalogKey,
  parseAllowedHosts,
  parseByteRange,
  parsePublicBlobUrl,
  safeMediaRelativePath,
  sanitizeFilename,
  srtToVtt,
  validateBlobMedia,
  validateCatalogEntry,
  validateRemoteVideoUrl,
  validateSubtitleTrack,
  videoContentType,
} from '../lib/media-rules.ts'

const HOSTS = ['cdn.example.com', 'media.example.org']

test('parseByteRange reads single ranges', () => {
  assert.equal(parseByteRange(null, 1000), null)
  assert.deepEqual(parseByteRange('bytes=0-99', 1000), { start: 0, end: 99 })
  assert.deepEqual(parseByteRange('bytes=100-', 1000), { start: 100, end: 999 })
  assert.deepEqual(parseByteRange('bytes=-100', 1000), { start: 900, end: 999 })
  assert.deepEqual(parseByteRange('bytes=0-99999', 1000), { start: 0, end: 999 })
  assert.deepEqual(parseByteRange('bytes=-5000', 1000), { start: 0, end: 999 })
})

test('parseByteRange rejects malformed and unsatisfiable ranges', () => {
  assert.throws(() => parseByteRange('bytes=abc', 1000), (error: unknown) => error instanceof ByteRangeError && error.code === 'invalid')
  assert.throws(() => parseByteRange('bytes=-', 1000), (error: unknown) => error instanceof ByteRangeError && error.code === 'invalid')
  assert.throws(() => parseByteRange('bytes=0-1,5-6', 1000), (error: unknown) => error instanceof ByteRangeError && error.code === 'invalid')
  assert.throws(() => parseByteRange('items=0-10', 1000), (error: unknown) => error instanceof ByteRangeError && error.code === 'invalid')
  assert.throws(() => parseByteRange('bytes=1000-', 1000), (error: unknown) => error instanceof ByteRangeError && error.code === 'unsatisfied')
  assert.throws(() => parseByteRange('bytes=5-2', 1000), (error: unknown) => error instanceof ByteRangeError && error.code === 'unsatisfied')
  assert.throws(() => parseByteRange('bytes=0-10', 0), (error: unknown) => error instanceof ByteRangeError && error.code === 'unsatisfied')
})

test('catalog keys follow movie and TV patterns', () => {
  assert.equal(catalogKeyFor(603), '603')
  assert.equal(catalogKeyFor(1396, 'tv', 1, 2), 'tv:1396:1:2')
  assert.equal(catalogKeyFor(0), null)
  assert.equal(catalogKeyFor(603, 'tv', 1), null)
  assert.equal(catalogKeyFor(603, 'tv', 0, 1), null)
  assert.equal(catalogKeyFor(1.5), null)
  assert.equal(isValidCatalogKey('603'), true)
  assert.equal(isValidCatalogKey('tv:1396:1:2'), true)
  assert.equal(isValidCatalogKey('../secret'), false)
  assert.equal(isValidCatalogKey('tv:1:0:1'), false)
})

test('media paths cannot escape the media directory', () => {
  assert.equal(safeMediaRelativePath('/media/clip.mp4'), 'clip.mp4')
  assert.equal(safeMediaRelativePath('/media/sub/clip.mp4'), 'sub/clip.mp4')
  assert.equal(safeMediaRelativePath('/media/../secret.mp4'), null)
  assert.equal(safeMediaRelativePath('/media//clip.mp4'), null)
  assert.equal(safeMediaRelativePath('/other/clip.mp4'), null)
  assert.equal(safeMediaRelativePath('/media/a\\b.mp4'), null)
})

test('allowed hosts are parsed and matched exactly or by subdomain', () => {
  const hosts = parseAllowedHosts(' CDN.example.com , bad host , media.example.org')
  assert.deepEqual(hosts, ['cdn.example.com', 'media.example.org'])
  assert.equal(isAllowedHost('cdn.example.com', hosts), true)
  assert.equal(isAllowedHost('eu.cdn.example.com', hosts), true)
  assert.equal(isAllowedHost('evilcdn.example.com', hosts), false)
  assert.equal(isAllowedHost('example.com', hosts), false)
})

test('remote video URLs must be HTTPS files on allowed hosts', () => {
  assert.equal(validateRemoteVideoUrl('https://cdn.example.com/a/b.mp4?token=1', HOSTS)?.hostname, 'cdn.example.com')
  assert.equal(validateRemoteVideoUrl('http://cdn.example.com/a.mp4', HOSTS), null)
  assert.equal(validateRemoteVideoUrl('https://cdn.example.com/a.m3u8', HOSTS), null)
  assert.equal(validateRemoteVideoUrl('https://user:pass@cdn.example.com/a.mp4', HOSTS), null)
  assert.equal(validateRemoteVideoUrl('https://cdn.example.com/a.mp4#frag', HOSTS), null)
  assert.equal(validateRemoteVideoUrl('https://other.example.net/a.mp4', HOSTS), null)
  assert.equal(validateRemoteVideoUrl('javascript:alert(1)', HOSTS), null)
  assert.equal(validateRemoteVideoUrl('https://cdn.example.com/a.MOV', HOSTS)?.pathname, '/a.MOV')
})

test('subtitle tracks are validated for label, language and location', () => {
  assert.deepEqual(validateSubtitleTrack({ label: 'English', lang: 'en', src: '/media/subs/en.vtt' }, HOSTS), {
    label: 'English',
    lang: 'en',
    src: '/media/subs/en.vtt',
  })
  assert.equal(validateSubtitleTrack({ label: 'English', lang: 'en', src: '/media/subs/en.exe' }, HOSTS), null)
  assert.equal(validateSubtitleTrack({ label: 'English', lang: 'english', src: '/media/subs/en.vtt' }, HOSTS), null)
  assert.equal(validateSubtitleTrack({ label: '', lang: 'en', src: '/media/subs/en.vtt' }, HOSTS), null)
  assert.equal(validateSubtitleTrack({ label: 'FR', lang: 'fr-FR', src: 'https://cdn.example.com/fr.srt' }, HOSTS)?.src, 'https://cdn.example.com/fr.srt')
  assert.equal(validateSubtitleTrack({ label: 'FR', lang: 'fr', src: 'https://other.example.net/fr.srt' }, HOSTS), null)
})

test('catalog entries require title, year, rights and an allowed source', () => {
  const valid = validateCatalogEntry(
    { title: ' Authorised Film ', year: 2020, rights: 'Owned outright', src: '/media/film.mp4' },
    HOSTS,
  )
  assert.deepEqual(valid, { title: 'Authorised Film', year: 2020, rights: 'Owned outright', src: '/media/film.mp4' })

  const remote = validateCatalogEntry(
    {
      title: 'Series',
      year: 2021,
      rights: 'Licensed',
      src: 'https://cdn.example.com/episode.mp4',
      subtitles: [
        { label: 'English', lang: 'en', src: '/media/en.vtt' },
        { label: 'Bad', lang: 'en', src: '/etc/passwd' },
      ],
    },
    HOSTS,
  )
  assert.equal(remote?.subtitles?.length, 1)

  assert.equal(validateCatalogEntry({ title: 'X', year: 2020, rights: 'Owned', src: '/media/../secret.mp4' }, HOSTS), null)
  assert.equal(validateCatalogEntry({ title: 'X', year: 2020, rights: 'Owned', src: '/media/file.jpeg' }, HOSTS), null)
  assert.equal(validateCatalogEntry({ title: 'X', year: 2020, rights: '', src: '/media/file.mp4' }, HOSTS), null)
  assert.equal(validateCatalogEntry({ title: 'X', year: 1700, rights: 'Owned', src: '/media/file.mp4' }, HOSTS), null)
  assert.equal(validateCatalogEntry({ title: '', year: 2020, rights: 'Owned', src: '/media/file.mp4' }, HOSTS), null)
  assert.equal(validateCatalogEntry({ title: 'X', year: 2020, rights: 'Owned', src: 'https://other.example.net/file.mp4' }, HOSTS), null)
})

test('blob media entries require a J4 video pathname on a public Blob store', () => {
  const url = 'https://dvcq0czitfzdihkx.public.blob.vercel-storage.com/j4/media/m-550-abc.mp4'
  const blob = { pathname: 'j4/media/m-550-abc.mp4', url, bytes: 1024, contentType: 'video/mp4' }
  const entry = validateCatalogEntry({ title: 'Film', year: 2024, rights: 'Owned', src: url, blob }, HOSTS)
  assert.deepEqual(entry, { title: 'Film', year: 2024, rights: 'Owned', src: url, blob })

  assert.equal(
    validateCatalogEntry({ title: 'Film', year: 2024, rights: 'Owned', src: url, blob: { ...blob, pathname: 'j4/media/other.mp4' } }, HOSTS),
    null,
  )
  assert.equal(
    validateCatalogEntry({ title: 'Film', year: 2024, rights: 'Owned', src: url, blob: { ...blob, pathname: '../secret.mp4' } }, HOSTS),
    null,
  )
  assert.equal(
    validateCatalogEntry(
      { title: 'Film', year: 2024, rights: 'Owned', src: url, blob: { ...blob, url: url.replace('.public.', '.private.') } },
      HOSTS,
    ),
    null,
  )
  assert.equal(
    validateCatalogEntry({ title: 'Film', year: 2024, rights: 'Owned', src: url, blob: { ...blob, url: url.replace('.com/', '.com.evil.test/') } }, HOSTS),
    null,
  )

  assert.deepEqual(validateBlobMedia({ pathname: 'j4/media/a.mp4', url: 'https://store.public.blob.vercel-storage.com/j4/media/a.mp4', bytes: -5, contentType: 'text/html' }), {
    pathname: 'j4/media/a.mp4',
    url: 'https://store.public.blob.vercel-storage.com/j4/media/a.mp4',
  })
  assert.equal(validateBlobMedia({ pathname: 'j4/media/a.mp4', url, bytes: 10 }), null)
  assert.equal(validateBlobMedia(null), null)
})

test('blob pathnames stay inside the J4 media prefix and are video files', () => {
  assert.equal(isValidBlobVideoPathname('j4/media/m-550-abc.mp4'), true)
  assert.equal(isValidBlobVideoPathname('j4/media/tv-1396-s1-e1-abc.webm'), true)
  assert.equal(isValidBlobVideoPathname('j4/media/notes.txt'), false)
  assert.equal(isValidBlobVideoPathname('j4/media/../escape.mp4'), false)
  assert.equal(isValidBlobVideoPathname('j4/media/nested/file.mp4'), false)
  assert.equal(isValidBlobVideoPathname('j4/media/M-550.mp4'), false)
  assert.equal(isValidBlobVideoPathname('other/m-550.mp4'), false)
  assert.equal(isValidBlobVideoPathname(42), false)

  const url = 'https://dvcq.public.blob.vercel-storage.com/j4/media/a.mp4'
  assert.equal(parsePublicBlobUrl(url)?.hostname, 'dvcq.public.blob.vercel-storage.com')
  assert.equal(parsePublicBlobUrl(url.replace('.public.', '.private.')), null)
  assert.equal(parsePublicBlobUrl(url.replace('vercel-storage.com', 'vercel-storage.com.evil.test')), null)
  assert.equal(parsePublicBlobUrl(`${url}?download=1`), null)
  assert.equal(parsePublicBlobUrl(url.replace('https://', 'http://')), null)
})

test('extensions and content types are restricted to video formats', () => {
  assert.equal(extensionOf('https://cdn.example.com/a/b.MP4?x=1.mp4'), '.mp4')
  assert.equal(videoContentType('clip.webm'), 'video/webm')
  assert.equal(videoContentType('clip.unknown'), 'application/octet-stream')
})

test('SRT is converted to WebVTT without duplicating the header', () => {
  const srt = '1\r\n00:00:01,500 --> 00:00:04,000\r\nHello\r\n'
  const vtt = srtToVtt(srt)
  assert.match(vtt, /^WEBVTT\n\n1\n00:00:01\.500 --> 00:00:04\.000\nHello/)
  const already = srtToVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHi')
  assert.equal(already.match(/WEBVTT/g)?.length, 1)
})

test('filenames are sanitised for Content-Disposition', () => {
  assert.equal(sanitizeFilename('A/B:C*D?"E<F>G|H'), 'ABCDEFGH')
  assert.equal(sanitizeFilename('   '), 'J4 MOVIES')
  assert.equal(sanitizeFilename('x'.repeat(300)).length, 120)
})

test('playability assessment flags unsupported codecs and containers', () => {
  assert.deepEqual(assessPlayability({ container: 'mov,mp4,m4a,3gp,3g2,mj2', videoCodec: 'h264', audioCodecs: ['aac'] }), { playable: true })
  assert.deepEqual(assessPlayability({ container: 'matroska,webm', videoCodec: 'vp9', audioCodecs: ['opus'] }), { playable: true })
  assert.equal(assessPlayability({ container: 'matroska', videoCodec: 'h264', audioCodecs: ['aac'] }).playable, false)
  assert.equal(assessPlayability({ container: 'mov,mp4,m4a,3gp,3g2,mj2', videoCodec: 'hevc', audioCodecs: ['aac'] }).playable, false)
  assert.equal(assessPlayability({ container: 'mov,mp4,m4a,3gp,3g2,mj2', videoCodec: 'h264', audioCodecs: ['pcm_s16le'] }).playable, false)
  assert.equal(assessPlayability({ container: 'mp4', videoCodec: null, audioCodecs: [] }).playable, false)
})
