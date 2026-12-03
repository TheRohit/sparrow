/* A port of voice_gate_v5.py, with the parts of voice_gate_v3.py and voice_gate_v4.py it builds on, from
   https://huggingface.co/poseljacob/Inkling-2-Mini-tweet-v5 (MIT). Python's \b and \d also match non-English
   letters and digits while JavaScript's don't, so results can differ only around such characters. */

type Pattern = [name: string, pattern: RegExp]

export const ANTITHESIS_PATTERNS: Pattern[] = [
  [
    'not_x_its_y',
    /\b(?:it(?:'s|’s| is)|that(?:'s|’s| is)|this is|they(?:'re|’re| are))\s+not\s+[^.!?\n]{2,65}[.,;:\n]+\s*(?:it(?:'s|’s| is)|that(?:'s|’s| is)|this is|they(?:'re|’re| are))\b/is,
  ],
  [
    'is_not_x_it_is_y',
    /\b(?:is|are|was|were)\s+not\s+[^.!?\n]{2,60}[.,;:\n]+\s*(?:it|they|this|that)(?:\s+(?:is|are|was|were)|(?:'s|’s|'re|’re))\b/is,
  ],
  [
    'isnt_x_its_y',
    /\b(?:isn't|isn’t|aren't|aren’t|wasn't|wasn’t|weren't|weren’t)\s+[^.!?\n]{2,65}[.,;:\n]+\s*(?:it(?:'s|’s| is| was)|they(?:'re|’re| are| were)|that(?:'s|’s| is| was))\b/is,
  ],
  [
    'never_x_it_was_y',
    /\b(?:was|were|is|are)\s+never\s+[^.!?\n]{2,55}[.,;:\n]+\s*(?:it(?:'s|’s| is| was)|they(?:'re|’re| are| were)|that(?:'s|’s| is| was))\b/is,
  ],
  ['not_about_x_about_y', /\bnot\s+(?:just\s+)?about\s+[^.!?\n]{2,55}[.,;:\n]+\s*(?:it(?:'s|’s| is)\s+)?about\b/is],
  [
    'not_x_comma_its_y',
    /\bnot\s+(?:a\s+|an\s+|the\s+)?[A-Za-z0-9\s-]{2,40},\s*(?:it(?:'s|’s| is)|but\s+(?:a|an|the|it))\b/is,
  ],
  ['double_not_fragments', /\bnot\s+[A-Za-z0-9\s-]{2,22}\.\s*not\s+[A-Za-z0-9\s-]{2,22}\./is],
  ['not_because_because', /\bnot\s+because\s+[^.!?\n]{3,55}[.,;\n]+\s*(?:it(?:'s|’s| is)\s+)?because\b/is],
  ['less_x_more_y', /\bless\s+(?:about\s+)?[A-Za-z0-9\s-]{2,30},\s*more\s+(?:about\s+)?[A-Za-z0-9\s-]{2,30}/is],
  ['stop_x_start_y', /\bstop\s+[^.!?\n]{3,45}[.,;\n]+\s*start\s+/is],
  ['x_not_y_closer', /(?:^|\n)[A-Z][^.!\n]{2,28}\.\s+Not\s+[^.!\n]{2,28}\.(?:\s*$|\n)/is],
]

export const BANNED_SLOP_PATTERNS: Pattern[] = [
  ['em_dash', /—/i],
  ['hashtag', /(?:^|\s)#[A-Za-z][A-Za-z0-9_]*/i],
  [
    'ai_buzzword',
    /\b(?:revolutionize|game[- ]changer|tapestry|delve|seamlessly|unlock the power|supercharge|elevate your|in today's fast[- ]paced|paradigm shift|synergy)\b/i,
  ],
  ['meta_preamble', /^(?:here(?:'s| is) (?:a |the )?(?:draft|tweet|post)|sure[,!:]|certainly[,!:])/i],
  ['emoji_spam', /[1-9]️⃣|🚨|👇/iu],
  ['unicode_math', /[\u{1D400}-\u{1D7FF}]/iu],
  ['placeholder', /@?\[(?:agent|link|name|company|handle|url|product|tool|insert)[^\]]*\]/i],
]

export const COPYWRITER_PATTERNS: Pattern[] = [
  ['num1_reason', /(?:^|\n)\s*the\s+#?1\s+(?:reason|mistake|thing|way)\b/im],
  ['heres_how_why', /(?:^|\n)\s*here(?:'s|’s| is)\s+(?:how|why|what|the\s+\d+[- ]step)\b/im],
  ['what_if_pitch', /(?:^|\n)\s*what\s+if\s+you\s+(?:could|gave|had|stopped|built)\b/im],
  ['one_thing_in_common', /\ball\s+have\s+one\s+thing\s+in\s+common\b/im],
  ['takeaway_label', /(?:^|\n)\s*(?:the\s+)?takeaway(?:\s+changed|\s*:|\s+is)\b/im],
  ['let_that_sink', /\b(?:let\s+that\s+sink\s+in|read\s+that\s+again|think\s+about\s+that)\b/im],
  ['the_secret_is', /(?:^|\n)\s*the\s+(?:secret|truth|reality)\s+(?:is|isn't|wasn't)\b/im],
]

export const V5_AI_CRUTCH_PATTERNS: Pattern[] = [
  ['why_because_qa', /(?:^|\n)\s*why\?\s+because\b/ims],
  ['heres_how_to_do_it', /\bhere(?:'s|’s| is)\s+how\s+to\s+do\s+it\b/ims],
  ['label_colon_line', /(?:^|\n)\s*(?:fix|result|verdict|moral|lesson|tl;?dr)\s*:\s/ims],
  ['thats_it_closer', /\bthat(?:'s|’s)\s+it\.\s*that(?:'s|’s)\s+the\b/ims],
  ['still_underrated_closer', /\bis\s+still\s+underrated\.?\s*$/ims],
  ['not_a_closer', /\bis\s+a\s+[a-z -]{2,24},\s*not\s+a\s+[a-z -]{2,24}\.?\s*$/ims],
  ['swarm_of_multi_agents', /\bswarm\s+of\s+multi[- ]agents?\b/ims],
  ['double_etc', /\betc\.?\b.*\betc\.?\b/ims],
]

const MODEL_TOOL_RE =
  /\b(?:Qwen[\w.-]*|Llama[\w.-]*|Mistral[\w.-]*|DeepSeek[\w.-]*|Jarvis[\w.-]*|Mixtral[\w.-]*|Gemma[\w.-]*|Phi-[\w.-]+|GPT-\d[\w.-]*|Claude(?:\s+Code|[\s-]?\d[\w.-]*)?|Gemini(?:[\s-]?\d[\w.-]*)?|Opus(?:[\s-]?\d[\w.-]*)?|Sonnet(?:[\s-]?\d[\w.-]*)?|Haiku(?:[\s-]?\d[\w.-]*)?|Grok(?:[\s-]?\d[\w.-]*)?|Codex|ChatGPT|Inkling[\w.-]*|SOTA)\b/gi
const HANDLE_RE = /(?<![A-Za-z0-9_])@([A-Za-z0-9_]{2,25})/g
const URL_RE = /(?:https?:\/\/\S+|\b[a-z0-9-]+\.(?:com|dev|ai|io|org|co|net|app)(?:\/\S*)?)/gi
const NUM_RE = /(?<![A-Za-z0-9_])(\$?\d+(?:[.,]\d+)?(?:\s*(?:%|x|X|k|K|m|M|b|B|times))?)(?![A-Za-z0-9_])/g

const NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  twelve: '12',
}

const length = (text: string) => [...text].length
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function matching(patterns: Pattern[], text: string, prefix: string) {
  return patterns.filter(([, pattern]) => pattern.test(text)).map(([name]) => `${prefix}:${name}`)
}

export function hasAntithesis(text: string) {
  return matching(ANTITHESIS_PATTERNS, text, 'antithesis')
}

export function v5CrutchViolations(draft: string) {
  return [...matching(COPYWRITER_PATTERNS, draft, 'copywriter'), ...matching(V5_AI_CRUTCH_PATTERNS, draft, 'ai_crutch')]
}

function promptNumbers(promptText: string) {
  const nums = new Set<string>()
  for (const [raw] of promptText.matchAll(/\d+(?:\.\d+)?/g)) {
    nums.add(raw)
    if (raw.includes('.')) nums.add(raw.split('.')[0])
  }
  const low = promptText.toLowerCase()
  for (const [word, digit] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(low)) nums.add(digit)
  }
  return nums
}

export function coherenceViolationsV4(draft: string, promptText = '') {
  const viols: string[] = []
  const t = draft.trim()
  const low = t.toLowerCase()

  if ((low.match(/\bis the\b/g) ?? []).length >= 3) viols.push('coherence:is_the_chain')
  if ((low.match(/\bare the\b/g) ?? []).length >= 3) viols.push('coherence:are_the_chain')

  const toks = low.match(/[a-z0-9']+/g) ?? []
  if (toks.length >= 12) {
    const trigrams = new Map<string, number>()
    for (let i = 0; i < toks.length - 2; i++) {
      const tg = `${toks[i]} ${toks[i + 1]} ${toks[i + 2]}`
      const seen = (trigrams.get(tg) ?? 0) + 1
      trigrams.set(tg, seen)
      if (seen >= 3) {
        viols.push(`coherence:repeat_3gram:${tg}`)
        break
      }
    }
  }

  const dup = low.match(/\b([a-z]{3,})\s+\1\b/)
  if (dup && !['very', 'really', 'had', 'that'].includes(dup[1])) viols.push(`coherence:dup_word:${dup[1]}`)

  if (t.endsWith(':')) viols.push('coherence:dangling_colon')

  if (promptText) {
    const pLow = promptText.toLowerCase()
    if (pLow.includes('lora') && /\blores?\b/.test(low)) viols.push('coherence:typo_lores')
    if (pLow.includes('agent') && /\bagnets?\b/.test(low)) viols.push('coherence:typo_agnets')
    if (pLow.includes('kernel') && /\bkernal\b/.test(low)) viols.push('coherence:typo_kernal')
  }

  return viols
}

export function factualGroundingViolations(promptText: string, draft: string) {
  if (!promptText) return []
  const viols: string[] = []
  const pLow = promptText.toLowerCase()

  const pHandles = new Set([...promptText.matchAll(HANDLE_RE)].map((m) => m[1].toLowerCase()))
  for (const [, handle] of draft.matchAll(HANDLE_RE)) {
    if (!pHandles.has(handle.toLowerCase())) viols.push(`invented_handle:@${handle}`)
  }

  const clean = (url: string) => url.toLowerCase().replace(/[.,)]+$/, '')
  const pUrls = new Set([...promptText.matchAll(URL_RE)].map((m) => clean(m[0])))
  for (const [url] of draft.matchAll(URL_RE)) {
    const u = clean(url)
    if (!pUrls.has(u) && !pLow.includes(u)) viols.push(`invented_url:${u}`)
  }

  for (const [model] of draft.matchAll(MODEL_TOOL_RE)) {
    const mLow = model.toLowerCase().replaceAll('-', ' ')
    const stem = mLow.split(/\s+/)[0]
    if (!pLow.includes(mLow) && !pLow.includes(stem)) viols.push(`invented_model:${model}`)
  }

  const pNums = promptNumbers(promptText)
  const listIndices = new Set<string>()
  for (const line of draft.split('\n')) {
    const index = line.match(/^\s*([1-9])\.\s+/)
    if (index) listIndices.add(index[1])
  }

  for (const m of draft.matchAll(NUM_RE)) {
    const full = m[1].trim()
    const numCore = full.replace(/[^0-9.]/g, '')
    if (!numCore) continue
    const after = draft.slice((m.index ?? 0) + m[0].length)
    const isMultOrUnit = /(?:%|x|X|times|\$|k|K|m|M|b|B)/.test(full)
    const isDuration = /^\s*(?:sec|second|min|minute|hour|hr|day|week|wk|month|mo|year|yr)s?\b/i.test(after)
    if (!isMultOrUnit && !isDuration && listIndices.has(numCore) && /^\.\s/.test(after)) continue
    const whole = numCore.split('.')[0]
    if (pNums.has(numCore) || pNums.has(whole)) {
      if (
        isMultOrUnit &&
        /(?:x|X|times)/.test(full) &&
        !new RegExp(`\\b${escapeRegExp(numCore)}\\s*(?:x|times)\\b`).test(pLow)
      ) {
        viols.push(`invented_multiplier:${full}`)
      } else if (full.includes('%') && !pLow.includes(`${numCore}%`) && !pLow.includes(`${whole}%`)) {
        viols.push(`invented_pct:${full}`)
      } else if (full.includes('$') && !pLow.includes(`$${numCore}`)) {
        viols.push(`invented_dollar:${full}`)
      }
      continue
    }
    if (isMultOrUnit || isDuration || !['1', '2'].includes(numCore)) viols.push(`invented_num:${full}`)
  }

  return viols
}

export type GateScore = 0 | 0.5 | 1

const HARD_PREFIXES = ['antithesis:', 'copywriter:', 'ai_crutch:', 'slop:', 'coherence:', 'invented_']

/** 1 is clean, 0.5 has only soft problems (too long, a wall of text), 0 reads as AI or strays from the prompt. */
export function voiceGateV5(draft: string, promptText = ''): { score: GateScore; violations: string[] } {
  const t = draft.trim()
  const viols: string[] = []
  if (length(t) < 35) viols.push('too_short')
  if (length(t) > 650) viols.push('too_long')
  if (t.startsWith('"') && t.endsWith('"') && t.split('"').length - 1 === 2) viols.push('wrapped_in_quotes')

  viols.push(...hasAntithesis(t))
  viols.push(...v5CrutchViolations(t))
  viols.push(...matching(BANNED_SLOP_PATTERNS, t, 'slop'))
  viols.push(...coherenceViolationsV4(t, promptText))
  viols.push(...factualGroundingViolations(promptText, t))

  if (length(t) > 360 && !t.includes('\n')) viols.push('wall_of_text')

  if (viols.length === 0) return { score: 1, violations: [] }
  const hard = viols.some(
    (v) => HARD_PREFIXES.some((p) => v.startsWith(p)) || v === 'too_short' || v === 'wrapped_in_quotes',
  )
  return { score: hard ? 0 : 0.5, violations: viols }
}

export type Checked = { text: string; score: GateScore; violations: string[]; tries: number }

/* The same filter the writer's author used while training it: keep writing until a draft passes
   the gate, and if none does within `tries`, keep the best one rather than failing the batch. */
export async function writeUntilClean(
  write: () => Promise<string>,
  prompt: string,
  tries = 3,
): Promise<Checked | null> {
  let best: Checked | null = null
  for (let n = 1; n <= tries; n++) {
    const text = (await write()).trim()
    if (!text) continue
    const checked = { text, ...voiceGateV5(text, prompt), tries: n }
    if (checked.score === 1) return checked
    if (!best || checked.score > best.score) best = checked
  }
  return best
}
