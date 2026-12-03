import { Button } from '@ui-sdk/react/button'
import { Toggle } from '@ui-sdk/react/toggle'
import { DicesIcon, HistoryIcon, MoonIcon, SunIcon } from 'lucide-react'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Swap } from '@/components/swap'
import { Tip } from '@/components/tip'
import { useTheme } from '@/lib/theme'

const EXAMPLES = [
  'shipped the new onboarding flow, signups up 30% in a week',
  'hot take: most startups dont need kubernetes, one vps goes far',
  'spent 3 hours debugging, it was a missing await',
]

export const SURPRISES = [
  ...EXAMPLES,
  'first day at the new job and i already broke the coffee machine',
  'my 5 year old asked why the moon follows our car and i had no answer',
  'ran my first 10k this morning, slow but i finished',
  'unpopular opinion: meetings should have a price tag on the invite',
  'finally deleted twitter from my phone, now i just open it on my laptop',
  'our tiny bakery sold out of croissants before 9am again',
  'i read the docs first today and it saved me a whole afternoon',
  'learned more from one bad launch than from three good ones',
]

export function Nav({ onHistory, historyCount }: { onHistory?: () => void; historyCount?: number }) {
  return (
    <header className="kl-nav">
      <a className="kl-brand" href="/">
        <img className="kl-mark" src="/icon.svg" alt="" width={30} height={30} draggable={false} />
        Sparrow
      </a>
      {onHistory && (
        <Button className="kl-navbtn" onClick={onHistory}>
          <HistoryIcon aria-hidden="true" />
          History
          {historyCount ? (
            <span className="sr-only">
              , {historyCount} {historyCount === 1 ? 'spark' : 'sparks'}
            </span>
          ) : null}
        </Button>
      )}
      <ThemeToggle />
    </header>
  )
}

export type Angle = { word: string; icon: string; tip: string; placeholder: string; sparks: string[] }

export const ANGLES: Angle[] = [
  {
    word: 'thought',
    icon: 'thought',
    tip: 'Try a thought',
    placeholder: 'Half a thought, a hot take, a win from today…',
    sparks: [
      'i read the docs first today and it saved me a whole afternoon',
      'learned more from one bad launch than from three good ones',
      'my 5 year old asked why the moon follows our car and i had no answer',
    ],
  },
  {
    word: 'hot take',
    icon: 'pepper',
    tip: 'Try a hot take',
    placeholder: 'Your spiciest opinion, unfiltered…',
    sparks: [
      'hot take: most startups dont need kubernetes, one vps goes far',
      'unpopular opinion: meetings should have a price tag on the invite',
      'dark mode is not a feature, it is a human right',
    ],
  },
  {
    word: 'win',
    icon: 'trophy',
    tip: 'Try a win',
    placeholder: 'Something that went right today…',
    sparks: [
      'shipped the new onboarding flow, signups up 30% in a week',
      'ran my first 10k this morning, slow but i finished',
      'our cloud bill went from $400 to $12 after one weekend of cleanup',
    ],
  },
  {
    word: 'photo',
    icon: 'camera',
    tip: 'Try a photo',
    placeholder: 'Drop in a photo, or say what’s in it…',
    sparks: [
      'photo of my desk at 2am, three monitors and one cold coffee',
      'photo of the empty croissant tray, our tiny bakery sold out before 9am',
      'photo of my very first 10k medal',
    ],
  },
  {
    word: 'rant',
    icon: 'megaphone',
    tip: 'Try a rant',
    placeholder: 'What’s bugging you right now…',
    sparks: [
      'spent 3 hours debugging, it was a missing await',
      'why does every app want an account before i can read one page',
      'first day at the new job and i already broke the coffee machine',
    ],
  },
  {
    word: 'question',
    icon: 'thinking',
    tip: 'Try a question',
    placeholder: 'Something you’re curious about…',
    sparks: [
      'honest question: does anyone actually read release notes?',
      'what is the one app you would never delete from your phone?',
      'is it just me or are standups getting longer every week?',
    ],
  },
]

const OUTCOMES = [
  { word: 'tweet', icon: 'speech' },
  { word: 'post', icon: 'pushpin' },
  { word: 'banger', icon: 'fire' },
]

const STYLES = [
  { word: 'style', icon: 'sunglasses' },
  { word: 'words', icon: 'memo' },
  { word: 'vibe', icon: 'sparkles' },
]

const STICKERS = [
  { angle: 0, c: '#f3e6cc', r: '-9deg', y: '2px' },
  { angle: 1, c: '#23201a', r: '6deg', y: '-8px' },
  { angle: 3, c: '#3d82f5', r: '-3deg', y: '-12px' },
  { angle: 5, c: '#8b6cff', r: '5deg', y: '-12px' },
  { angle: 2, c: '#ff5b3a', r: '-5deg', y: '-8px' },
  { angle: 4, c: '#ffffff', r: '8deg', y: '2px' },
]

const TAPS_BEFORE_CHEER = 4

function pickFrom(options: string[], previous: string | null) {
  const pool = options.filter((option) => option !== previous)
  return pool[Math.floor(Math.random() * pool.length)]
}

export function pickSurprise(previous: string | null) {
  return pickFrom(SURPRISES, previous)
}

function Emoji({ name, className }: { name: string; className?: string }) {
  return <img className={className} src={`/emoji/${name}.webp`} alt="" width={160} height={160} draggable={false} />
}

export function Hero({
  angle,
  onAngle,
  onSpark,
}: {
  angle: number
  onAngle: (index: number) => void
  onSpark: (spark: string) => void
}) {
  const [outcome, setOutcome] = useState(0)
  const [style, setStyle] = useState(0)
  const [taps, setTaps] = useState(0)
  const pick = ANGLES[angle]
  const result = OUTCOMES[outcome]
  const flavour = STYLES[style]

  useEffect(() => {
    for (const { icon } of [...ANGLES, ...OUTCOMES, ...STYLES]) new Image().src = `/emoji/${icon}.webp`
  }, [])

  const lastSpark = useRef<string | null>(null)

  function spark(options: string[]) {
    const next = pickFrom(options, lastSpark.current)
    lastSpark.current = next
    onSpark(next)
  }

  function tap(next: () => void) {
    next()
    setTaps((t) => t + 1)
  }

  return (
    <section className="kl-hero">
      <div className="kl-stickers">
        {STICKERS.slice(0, 3).map((s, i) => (
          <Sticker
            key={s.angle}
            {...s}
            i={i}
            onPick={() => {
              onAngle(s.angle)
              spark(ANGLES[s.angle].sparks)
            }}
          />
        ))}
        <span className="kl-doodle" aria-hidden="true">
          you
          <svg viewBox="0 0 34 26" fill="none" aria-hidden="true">
            <path d="M2 6c9-4 20-3 25 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path
              d="M22 13.5l5.5 1.5 1-5.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <Button
          className="kl-sticker kl-sticker--you"
          style={{ '--i': 3 } as CSSProperties}
          aria-label="Fill in a surprise spark"
          onClick={() => spark(SURPRISES)}
        >
          <Emoji name="fire" />
        </Button>
        {STICKERS.slice(3).map((s, i) => (
          <Sticker
            key={s.angle}
            {...s}
            i={i + 4}
            onPick={() => {
              onAngle(s.angle)
              spark(ANGLES[s.angle].sparks)
            }}
          />
        ))}
      </div>
      <h1>
        <span>
          Rough{' '}
          <Marker icon={pick.icon} word={pick.word} onNext={() => tap(() => onAngle((angle + 1) % ANGLES.length))} />{' '}
          in.
        </span>{' '}
        <span>
          Real{' '}
          <Marker
            icon={result.icon}
            word={result.word}
            onNext={() => tap(() => setOutcome((outcome + 1) % OUTCOMES.length))}
          />{' '}
          out,
        </span>{' '}
        <span>
          in your own{' '}
          <Marker
            icon={flavour.icon}
            word={flavour.word}
            onNext={() => tap(() => setStyle((style + 1) % STYLES.length))}
          />
          .
        </span>
      </h1>
      <p className="kl-swap-hint" id="kl-swap-hint">
        <Swap>
          {taps < TAPS_BEFORE_CHEER ? 'Tap a highlighted word to swap it.' : 'Every mix still works. Keep tapping.'}
        </Swap>
        <svg viewBox="0 0 22 18" fill="none" aria-hidden="true">
          <path d="M2 15c7 1 13-3 16-11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <path
            d="M14 5.5l4.2-2 1.3 4.6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </p>
      <p className="kl-lede">
        Type half a thought or drop in a photo. Get drafts that sound like <b>you on a good day</b>, not like a brand
        account.
      </p>
    </section>
  )
}

function Sticker({
  angle,
  c,
  r,
  y,
  i,
  onPick,
}: {
  angle: number
  c: string
  r: string
  y: string
  i: number
  onPick: () => void
}) {
  const { icon, tip } = ANGLES[angle]
  return (
    <Tip
      label={tip}
      trigger={
        <Button
          className="kl-sticker"
          style={{ '--c': c, '--r': r, '--y': y, '--i': i } as CSSProperties}
          onClick={onPick}
        />
      }
    >
      <Emoji name={icon} />
    </Tip>
  )
}

/* A highlighted word that cycles on tap. Its width eases between words instead of jumping. */
function Marker({ icon, word, onNext }: { icon: string; word: string; onNext: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const last = useRef<number | null>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure each time the word changes.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const next = el.getBoundingClientRect().width
    const prev = last.current
    last.current = next
    if (prev === null || prev === next || typeof el.animate !== 'function') return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.animate([{ width: `${prev}px` }, { width: `${next}px` }], {
      duration: 320,
      easing: 'cubic-bezier(0.22, 1.32, 0.36, 1)',
    })
  }, [word])

  return (
    <Button ref={ref} className="kl-marker" aria-describedby="kl-swap-hint" onClick={onNext}>
      <Emoji key={icon} name={icon} className="kl-marker-icon" />
      <Swap>{word}</Swap>
    </Button>
  )
}

export function Footer() {
  return (
    <footer className="kl-footer">
      <p>
        Model used:{' '}
        <a href="https://huggingface.co/poseljacob/Inkling-2-Mini-tweet-v5" target="_blank" rel="noreferrer">
          Inkling-2-Mini-tweet-v5
        </a>
      </p>
      <p>
        <a href="https://github.com/TheRohit/sparrow" target="_blank" rel="noreferrer">
          Open source on GitHub
        </a>
      </p>
    </footer>
  )
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const dark = theme === 'dark'
  return (
    <Tip
      label="Dark theme"
      trigger={
        <Toggle
          className="kl-navbtn kl-navbtn--icon"
          pressed={dark}
          onPressedChange={(pressed) => setTheme(pressed ? 'dark' : 'light')}
        />
      }
    >
      <MoonIcon className="kl-when-light" aria-hidden="true" />
      <SunIcon className="kl-when-dark" aria-hidden="true" />
    </Tip>
  )
}

export function Examples({ onPick }: { onPick: (example: string) => void }) {
  const last = useRef<string | null>(null)

  function surprise() {
    const pick = pickSurprise(last.current)
    last.current = pick
    onPick(pick)
  }

  return (
    <section className="kl-results kl-examples" aria-labelledby="examples-title">
      <div className="kl-examples-head">
        <h2 id="examples-title">No spark yet? Borrow one.</h2>
        <Button className="kl-ghost kl-surprise" onClick={surprise}>
          <DicesIcon aria-hidden="true" />
          Surprise me
        </Button>
      </div>
      <div className="kl-chips">
        {EXAMPLES.map((example) => (
          <Button key={example} className="kl-chip" onClick={() => onPick(example)}>
            {example}
          </Button>
        ))}
      </div>
    </section>
  )
}
