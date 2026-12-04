export const DAILY_LIMIT = 50

/* What Tinker charges for the writer (Inkling 2 Mini), in dollars per million tokens. Captions and condensing
   use the free tier, so only writer tokens count toward the budget. */
export const WRITER_PRICE = { prefill: 0.15, sample: 0.5 }

export type Tokens = { prefill: number; sample: number }

export function addTokens(tokens: Tokens | undefined, prefill: number, sample: number): Tokens {
  return { prefill: (tokens?.prefill ?? 0) + prefill, sample: (tokens?.sample ?? 0) + sample }
}

export function costOf(tokens: Tokens | undefined) {
  if (!tokens) return 0
  return (tokens.prefill * WRITER_PRICE.prefill + tokens.sample * WRITER_PRICE.sample) / 1_000_000
}

export type Usage = { day: string; used: number }
export type Allowance = { left: number; limit: number; resetsAt: number }

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10)

function nextMidnight(now: number) {
  const date = new Date(now)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
}

function usedToday(usage: Usage | undefined, now: number) {
  return usage?.day === dayOf(now) ? usage.used : 0
}

export function allowanceOf(usage: Usage | undefined, now: number, limit = DAILY_LIMIT): Allowance {
  return { left: Math.max(0, limit - usedToday(usage, now)), limit, resetsAt: nextMidnight(now) }
}

export function spend(usage: Usage | undefined, now: number, limit = DAILY_LIMIT) {
  const used = usedToday(usage, now)
  const next = { day: dayOf(now), used: used < limit ? used + 1 : used }
  return { ok: used < limit, usage: next, allowance: allowanceOf(next, now, limit) }
}

/** Gives back a use taken on `day`, if that day is still today. */
export function giveBack(usage: Usage | undefined, day: string, now: number): Usage | undefined {
  if (!usage || usage.day !== day || day !== dayOf(now)) return usage
  return { day, used: Math.max(0, usage.used - 1) }
}

/** What's left as of `now`, counting a new day as a fresh start even if nobody told the client. */
export function leftNow(allowance: Allowance, now: number) {
  return now >= allowance.resetsAt ? allowance.limit : allowance.left
}

export function untilReset(allowance: Allowance, now: number) {
  const hours = Math.ceil((allowance.resetsAt - now) / 3_600_000)
  return hours <= 1 ? 'within the hour' : `in ${hours} hours`
}

/* One IPv6 user usually holds a whole /64, billions of addresses, so count the block, not the address. */
export function networkOf(ip: string) {
  if (!ip.includes(':')) return ip
  const [head, tail = ''] = ip.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const full = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return `${full
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`
}
