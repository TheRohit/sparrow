export const TWEET_LIMIT = 280
export const SPARK_LIMIT = 600
export const MODEL_URL = 'https://huggingface.co/poseljacob/Inkling-2-Mini-tweet-v5'

export function tweetLength(text: string) {
  return [...text].length
}

export function heatWord(temperature: number) {
  if (temperature < 0.5) return 'careful'
  if (temperature < 0.85) return 'natural'
  if (temperature < 1.05) return 'loose'
  return 'unhinged'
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

const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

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
  return error instanceof Error ? error.message : String(error)
}
