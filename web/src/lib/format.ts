import type { Length } from './types'

export const TWEET_LIMIT = 280
export const SPARK_LIMIT = 3000

export const LENGTHS: Length[] = ['short', 'medium', 'long']
export const DEFAULT_LENGTH: Length = 'medium'

/* The writer echoes the length of whatever it is given, so a spark longer than `fits` is boiled
   down first. Short sparks are never padded out: that would mean making things up. */
export const LENGTH_INFO: Record<Length, { word: string; hint: string; fits: number }> = {
  short: { word: 'Short', hint: 'one punchy line', fits: 100 },
  medium: { word: 'Medium', hint: 'a couple of lines', fits: 200 },
  long: { word: 'Long', hint: 'up to the full 280', fits: 280 },
}

/** The opening sentences of `text` that fit in `fits` characters, or its first words when one sentence is too long. */
export function trimToFit(text: string, fits: number) {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (tweetLength(flat) <= fits) return flat
  let kept = ''
  for (const [sentence] of flat.matchAll(/[^.!?…]+[.!?…]*["'”’)\]]*\s*/g)) {
    if (tweetLength(kept + sentence.trimEnd()) > fits) break
    kept += sentence
  }
  if (kept.trim()) return kept.trim()
  const words = flat.split(' ')
  while (words.length > 1 && tweetLength(words.join(' ')) > fits) words.pop()
  return [...words.join(' ')].slice(0, fits).join('')
}

export function isLength(value: unknown): value is Length {
  return typeof value === 'string' && (LENGTHS as string[]).includes(value)
}

export function tweetLength(text: string) {
  return [...text].length
}

/** Where long text folds: the last paragraph, sentence or word break within `keep` characters,
    or -1 when folding would hide less than `slack` characters. */
export function foldPoint(text: string, keep: number, slack: number) {
  if (text.length <= keep + slack) return -1
  const lead = text.slice(0, keep + 1)
  const floor = keep / 2

  const paragraph = lead.lastIndexOf('\n\n')
  if (paragraph >= floor) return paragraph

  let sentence = -1
  for (const match of lead.matchAll(/[.!?…]["'”’)\]]*(?=\s)/g)) sentence = match.index + match[0].length
  if (sentence >= floor) return sentence

  const word = lead.search(/\s\S*$/)
  if (word >= floor) return word

  const pair = text.charCodeAt(keep - 1)
  return pair >= 0xd800 && pair <= 0xdbff ? keep - 1 : keep
}

export const SPICE_MIN = 1
export const SPICE_MAX = 10
export const DEFAULT_SPICE = 5

/* Spice is the user's word for sampling temperature: level 1 is 0.3, level 10 is 1.2. */
export function spiceLevel(temperature: number) {
  return Math.min(SPICE_MAX, Math.max(SPICE_MIN, Math.round((temperature - 0.3) / 0.1) + 1))
}

export function spiceTemperature(level: number) {
  return Math.round((0.3 + (level - 1) * 0.1) * 100) / 100
}

export function spiceWord(level: number) {
  if (level <= 2) return 'Mild'
  if (level <= 6) return 'Medium'
  if (level <= 8) return 'Spicy'
  return 'Unhinged'
}

export function timeAgo(ts: number, now = Date.now()) {
  const s = Math.round((now - ts) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function pad(n: number) {
  return String(n).padStart(2, '0')
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** For each draft, the index of an earlier draft with the same words, or -1. */
export function duplicatesOf(texts: string[]) {
  const seen = new Map<string, number>()
  return texts.map((text, i) => {
    const key = normalize(text)
    const first = seen.get(key)
    if (first !== undefined) return first
    seen.set(key, i)
    return -1
  })
}

export function messageOf(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  // The work keeps going on the server, so the drafts still land in History once they're written.
  if (/^RPC call to \w+ timed out/.test(message))
    return 'This one is taking longer than usual. Your drafts will show up in History when they’re ready.'
  return message
}
