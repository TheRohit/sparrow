import type { H200k } from './h200k'

// Verbatim from train_writer_v5.py (WRITER_V5_SYSTEM).
export const WRITER_SYSTEM =
  'Turn a short rough spark into a tweet that sounds completely like a real person typing on X. ' +
  'Keep it sharp, direct, and natural — never like a marketer, AI assistant, or LinkedIn post. ' +
  'Stay faithful to the actual point and facts in the spark without inventing numbers, models, URLs, or @handles. ' +
  "Hard rules: no 'not X, it's Y' antithesis, no 'The #1 reason...', 'What if you...', 'Why? Because...', " +
  "'Here's how...', 'Fix:', em-dashes, or hashtags. Output only the tweet."

const MESSAGE_USER = 200000
const MESSAGE_SYSTEM = 200002
const CONTENT_TEXT = 200004
const END_MESSAGE = 200010
export const WRITER_STOP = 200006

/** The prompt tokens tml_v0's build_generation_prompt makes at effort 0, the format the writer was trained on. */
export function writerPrompt(tokenizer: H200k, spark: string) {
  const message = (role: number, text: string) => [role, CONTENT_TEXT, ...tokenizer.encode(text), END_MESSAGE]
  return [
    ...message(MESSAGE_SYSTEM, WRITER_SYSTEM),
    ...message(MESSAGE_SYSTEM, 'Thinking effort level: 0'),
    ...message(MESSAGE_USER, spark),
  ]
}

/** The tweet from a raw completion like `<|message_model|><|content_text|>…<|end_message|>…`. */
export function readReply(raw: string) {
  const start = raw.indexOf('<|content_text|>')
  const body = start === -1 ? raw : raw.slice(start + '<|content_text|>'.length)
  const end = body.search(/<\|[a-z0-9_]+\|>/)
  return (end === -1 ? body : body.slice(0, end)).trim()
}
