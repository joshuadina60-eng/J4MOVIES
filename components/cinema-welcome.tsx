'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { LoaderCircleIcon } from 'lucide-react'

type CinemaWelcomeProps = {
  title: string
  loading: boolean
  onFinish: () => void
}

const LETTER_START_MS = 220
const LETTER_STEP_MS = 58
const LOGO_AT_MS = 1850
const FINISH_AT_MS = 2700
const REDUCED_FINISH_MS = 300

type Letter = { char: string; delay: number }

function buildRow(text: string, startIndex: number): { letters: Letter[]; nextIndex: number } {
  const letters: Letter[] = []
  let index = startIndex
  for (const char of text) {
    if (char === ' ') {
      letters.push({ char: '\u00a0', delay: 0 })
      continue
    }
    letters.push({ char, delay: LETTER_START_MS + index * LETTER_STEP_MS })
    index += 1
  }
  return { letters, nextIndex: index }
}

const WELCOME_ROW = buildRow('WELCOME', 0)
const TO_ROW = buildRow('TO', WELCOME_ROW.nextIndex)
const BRAND_ROW = buildRow('J4MOVIES', TO_ROW.nextIndex)

function Row({ letters, spaced }: { letters: Letter[]; spaced?: boolean }) {
  return (
    <span aria-hidden="true" className="inline-flex justify-center">
      {letters.map((letter, index) => (
        <span
          key={`${letter.char}-${index}`}
          className="j4-intro-letter"
          style={{ animationDelay: `${letter.delay}ms`, marginRight: spaced && letter.char === '\u00a0' ? '0.4em' : undefined }}
        >
          {letter.char}
        </span>
      ))}
    </span>
  )
}

export function CinemaWelcome({ title, loading, onFinish }: CinemaWelcomeProps) {
  const [stage, setStage] = useState<'words' | 'logo'>('words')
  const [timelineDone, setTimelineDone] = useState(false)
  const finishRef = useRef(onFinish)
  finishRef.current = onFinish

  const finish = useCallback(() => setTimelineDone(true), [])

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers: number[] = []

    if (reduced) {
      setStage('logo')
      timers.push(window.setTimeout(finish, REDUCED_FINISH_MS))
    } else {
      timers.push(window.setTimeout(() => setStage('logo'), LOGO_AT_MS))
      timers.push(window.setTimeout(finish, FINISH_AT_MS))
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [finish])

  useEffect(() => {
    if (timelineDone && !loading) finishRef.current()
  }, [timelineDone, loading])

  return (
    <div
      className="j4-intro j4-player-in relative flex aspect-video max-h-[80vh] min-h-[300px] w-full items-center justify-center overflow-hidden rounded-xl shadow-[0_28px_90px_-30px_rgba(0,0,0,.95)] ring-1 ring-primary/25"
      role="status"
      aria-live="polite"
    >
      <div aria-hidden="true" className="j4-intro-scan" />
      <p className="sr-only">Welcome to J4 Movies. Preparing {title}.</p>

      {stage === 'words' ? (
        <div aria-hidden="true" className="relative z-10 flex flex-col items-center gap-3 px-5 text-center sm:gap-4">
          <span className="j4-intro-title flex items-center gap-[0.32em] text-base font-semibold tracking-[0.42em] text-white/85 uppercase sm:text-xl sm:tracking-[0.5em]">
            <Row letters={WELCOME_ROW.letters} />
            <Row letters={TO_ROW.letters} />
          </span>
          <span className="j4-intro-title flex text-4xl font-black italic sm:text-6xl md:text-7xl">
            <Row letters={BRAND_ROW.letters} />
          </span>
        </div>
      ) : (
        <div className="j4-intro-logo relative z-10 flex flex-col items-center gap-3 px-5 text-center sm:gap-4">
          <Image
            src="/icon.svg"
            alt=""
            aria-hidden="true"
            width={112}
            height={112}
            priority
            className="size-20 drop-shadow-[0_0_40px_rgba(229,9,20,.6)] sm:size-28"
          />
          <span className="bg-linear-to-b from-white via-[#d7d9dc] to-[#777b80] bg-clip-text font-sans text-4xl font-black tracking-[-0.06em] text-transparent italic drop-shadow-[0_0_28px_rgba(229,9,20,.45)] sm:text-5xl">
            J4 MOVIES
          </span>
          <span className="text-[0.6rem] font-semibold tracking-[0.42em] text-white/60 uppercase">Cinema</span>
        </div>
      )}

      {loading && (
        <p className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 text-xs text-white/60">
          <LoaderCircleIcon aria-hidden="true" className="size-3.5 animate-spin" />
          Preparing your screening…
        </p>
      )}

      {!timelineDone && (
        <button
          type="button"
          onClick={finish}
          className="absolute top-3 right-3 z-20 inline-flex h-9 items-center rounded-full border border-white/20 bg-black/40 px-4 text-[0.65rem] font-semibold tracking-[0.16em] text-white/85 uppercase backdrop-blur-sm transition hover:border-primary/70 hover:text-white sm:top-4 sm:right-4"
        >
          Skip intro
        </button>
      )}
    </div>
  )
}
