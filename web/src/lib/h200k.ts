const NONE = 0xffffffff
const UNSET = 0xfffffffe

// Rust's \s is Unicode White_Space. JS \s differs: it adds U+FEFF and misses U+0085.
const WS = '\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000'
// (?i:'s|'t|...) spelled out, since inline flags are newer than some runtimes. ſ case-folds to s.
const SUFFIX = "(?:'[sSſ]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])?"
const UPPER = '[\\p{Lu}\\p{Lt}\\p{Lm}\\p{Lo}\\p{M}]'
const LOWER = '[\\p{Ll}\\p{Lm}\\p{Lo}\\p{M}]'
const SPLIT = new RegExp(
  [
    `[^\\r\\n\\p{L}\\p{N}]?${UPPER}*${LOWER}+${SUFFIX}`,
    `[^\\r\\n\\p{L}\\p{N}]?${UPPER}+${LOWER}*${SUFFIX}`,
    '\\p{N}{1,3}',
    ` ?[^${WS}\\p{L}\\p{N}]+[\\r\\n/]*`,
    `[${WS}]*[\\r\\n]+`,
    `[${WS}]+(?![^${WS}])`,
    `[${WS}]+`,
  ].join('|'),
  'gu',
)

/**
 * Inkling's h200k tokenizer, matching tml_renderers' native one id for id. It splits text with the
 * o200k pattern, then runs backtracking BPE, which differs from tiktoken's greedy merge on a few
 * tokens. Data comes from scripts/build-h200k.py.
 */
export class H200k {
  private readonly offsets: Uint32Array
  private readonly bytes: Uint8Array
  private readonly leftLengths: Uint8Array
  private readonly prefixLengths: Uint8Array
  // Filled in as tokens come up, so loading stays cheap.
  private readonly halves: Uint32Array
  private readonly prefixes: Uint32Array
  private readonly table: Uint32Array
  private readonly mask: number
  private readonly maxLen: number
  private readonly scratch = new Uint8Array(512)
  private readonly hashes = new Uint32Array(512)

  constructor(data: ArrayBuffer) {
    const view = new DataView(data)
    const n = view.getUint32(0, true)
    const lengths = new Uint8Array(data, 8, n)
    const leftLengths = new Uint8Array(data, 8 + n, n)
    const prefixLengths = new Uint8Array(data, 8 + 2 * n, n)
    this.bytes = new Uint8Array(data, 8 + 3 * n, view.getUint32(4, true))

    this.offsets = new Uint32Array(n + 1)
    let maxLen = 0
    for (let i = 0; i < n; i++) {
      this.offsets[i + 1] = this.offsets[i] + lengths[i]
      maxLen = Math.max(maxLen, lengths[i])
    }
    this.maxLen = maxLen

    const size = 2 ** Math.ceil(Math.log2(n * 2.5))
    this.mask = size - 1
    this.table = new Uint32Array(size)
    for (let i = 0; i < n; i++) {
      let slot = hash(this.bytes, this.offsets[i], this.offsets[i + 1]) & this.mask
      while (this.table[slot]) slot = (slot + 1) & this.mask
      this.table[slot] = i + 1
    }

    this.leftLengths = leftLengths
    this.prefixLengths = prefixLengths
    this.halves = new Uint32Array(2 * n).fill(UNSET)
    this.prefixes = new Uint32Array(n).fill(UNSET)
  }

  encode(text: string): number[] {
    const out: number[] = []
    const encoder = new TextEncoder()
    for (const [piece] of text.matchAll(SPLIT)) this.bpe(encoder.encode(piece), out)
    return out
  }

  private bpe(buf: Uint8Array, out: number[]) {
    const tokens: number[] = []
    const open = new Uint8Array(buf.length + 1).fill(1)
    let pos = 0
    let next = this.longestPrefix(buf, 0)
    while (next !== NONE) {
      let token = next
      const last = tokens.length ? tokens[tokens.length - 1] : NONE
      for (;;) {
        const end = pos + this.length(token)
        if (open[end] && (last === NONE || this.validPair(last, token))) {
          tokens.push(token)
          pos = end
          next = this.longestPrefix(buf, end)
          break
        }
        if (this.prefix(token) !== NONE) {
          token = this.prefix(token)
          continue
        }
        open[pos] = 0
        if (last !== NONE) {
          tokens.pop()
          pos -= this.length(last)
        }
        next = last
        break
      }
    }
    for (const token of tokens) out.push(token)
  }

  private validPair(t1: number, t2: number) {
    let limit = Number.POSITIVE_INFINITY
    for (;;) {
      const combined = this.pair(t1, t2)
      if (combined !== NONE && combined < limit) return false
      if (t1 > t2) {
        limit = t1
        t1 = this.right(t1)
        if (t1 === limit) {
          limit = t2 + 1
          t2 = this.left(t2)
          if (t2 + 1 === limit) return true
        }
      } else {
        limit = t2 + 1
        t2 = this.left(t2)
        if (t2 + 1 === limit) {
          limit = t1
          t1 = this.right(t1)
          if (t1 === limit) return true
        }
      }
    }
  }

  private pair(t1: number, t2: number) {
    const a = this.bytes.subarray(this.offsets[t1], this.offsets[t1 + 1])
    const b = this.bytes.subarray(this.offsets[t2], this.offsets[t2 + 1])
    this.scratch.set(a)
    this.scratch.set(b, a.length)
    const combined = this.find(this.scratch, 0, a.length + b.length)
    return combined !== NONE && this.left(combined) === t1 && this.right(combined) === t2 ? combined : NONE
  }

  private left(id: number) {
    return this.half(id, 0)
  }

  private right(id: number) {
    return this.half(id, 1)
  }

  private half(id: number, side: 0 | 1) {
    let cached = this.halves[2 * id + side]
    if (cached === UNSET) {
      const start = this.offsets[id]
      const split = this.leftLengths[id]
      cached = !split
        ? id
        : side
          ? this.find(this.bytes, start + split, this.offsets[id + 1])
          : this.find(this.bytes, start, start + split)
      this.halves[2 * id + side] = cached
    }
    return cached
  }

  private prefix(id: number) {
    let cached = this.prefixes[id]
    if (cached === UNSET) {
      const size = this.prefixLengths[id]
      cached = size ? this.find(this.bytes, this.offsets[id], this.offsets[id] + size) : NONE
      this.prefixes[id] = cached
    }
    return cached
  }

  private longestPrefix(buf: Uint8Array, start: number) {
    const limit = Math.min(this.maxLen, buf.length - start)
    let h = 0x811c9dc5
    for (let k = 0; k < limit; k++) {
      h = Math.imul(h ^ buf[start + k], 0x01000193)
      this.hashes[k] = h >>> 0
    }
    for (let k = limit; k > 0; k--) {
      const found = this.lookup(this.hashes[k - 1], buf, start, start + k)
      if (found !== NONE) return found
    }
    return NONE
  }

  private find(buf: Uint8Array, start: number, end: number) {
    return this.lookup(hash(buf, start, end), buf, start, end)
  }

  private lookup(h: number, buf: Uint8Array, start: number, end: number) {
    for (let slot = h & this.mask; ; slot = (slot + 1) & this.mask) {
      const entry = this.table[slot]
      if (!entry) return NONE
      if (this.matches(entry - 1, buf, start, end)) return entry - 1
    }
  }

  private matches(id: number, buf: Uint8Array, start: number, end: number) {
    const at = this.offsets[id]
    if (this.offsets[id + 1] - at !== end - start) return false
    for (let k = 0; k < end - start; k++) if (this.bytes[at + k] !== buf[start + k]) return false
    return true
  }

  private length(id: number) {
    return this.offsets[id + 1] - this.offsets[id]
  }
}

function hash(buf: Uint8Array, start: number, end: number) {
  let h = 0x811c9dc5
  for (let i = start; i < end; i++) h = Math.imul(h ^ buf[i], 0x01000193)
  return h >>> 0
}
