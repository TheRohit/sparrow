import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { Agent, type Connection, type ConnectionContext, callable, getCurrentAgent } from 'agents'
import { generateText } from 'ai'

import { DEFAULT_LENGTH, isLength, LENGTH_INFO, SPARK_LIMIT, trimToFit, tweetLength } from '#/lib/format'
import { H200k } from '#/lib/h200k'
import vocabulary from '#/lib/h200k.bin'
import { DAILY_LIMIT, networkOf, untilReset } from '#/lib/quota'
import type { Draft, GenerateInput, Length, Run, TweetAgentState } from '#/lib/types'
import { writeUntilClean } from '#/lib/voice-gate'
import { readReply, WRITER_STOP, writerPrompt } from '#/lib/writer'

const CAPTION_PROMPT =
  'Describe this image as a rough tweet idea in one short sentence of 8 to 18 words. ' +
  'Mention any visible text. No hashtags, no emoji. Output only the sentence.'

const MERGE_PROMPT = (note: string) =>
  `Here is someone's rough note for a tweet: "${note}". ` +
  'Using the image as context, rewrite the note as one rough tweet idea of 8 to 18 words. ' +
  'Keep their point and wording where you can, and add only what the image makes clear. ' +
  'No hashtags, no emoji. Output only the sentence.'

const CONDENSE_TARGET: Record<Length, string> = {
  short: 'one line of 8 to 14 words',
  medium: 'a rough tweet idea of 15 to 25 words',
  long: 'a rough note of 25 to 35 words that keeps the main beats',
}

const CONDENSE_PROMPT = (note: string, length: Length) =>
  `Here is someone's rough note for a tweet:\n\n"""${note}"""\n\n` +
  `Boil it down to ${CONDENSE_TARGET[length]}, written as them, in their voice and words where you can. ` +
  'It must read as one clear, complete thought that a stranger would understand without the note, with the same feeling as the note. ' +
  'Keep their main point and the key facts and numbers exactly. Never add anything that is not in the note. ' +
  'No hashtags, no emoji. Output only the result.'

// Without this the base model reasons for thousands of tokens first: 4x slower, sometimes empty.
const CONDENSE_SYSTEM = 'Reasoning: low. Think as briefly as possible.'

const MAX_RUNS = 40
// Hashes are hex, so this name can't belong to a real visitor.
const EVERYONE = 'everyone'
const WRITE_TIMEOUT_MS = 45_000
// Durable Object SQLite caps a value at 2 MB. Phones send about 300 KB after resizing.
const MAX_IMAGE_BYTES = 1_500_000

export class TweetAgent extends Agent<Env, TweetAgentState> {
  initialState: TweetAgentState = { runs: [], pending: null }

  validateStateChange(_next: TweetAgentState, source: unknown) {
    if (source !== 'server') throw new Error('State is read-only for clients.')
  }

  private get tinker() {
    return createOpenAICompatible({
      name: 'tinker',
      baseURL: this.env.TINKER_BASE_URL,
      apiKey: this.env.TINKER_API_KEY,
    })
  }

  /* Starting up means any run in flight died with the old instance, so its "writing" state is stale. */
  onStart() {
    if (this.state.pending) this.setState({ ...this.state, pending: null })
  }

  /** Served by the Worker at /img/…; photos live in this agent's own storage, not R2. */
  getPhoto(key: string) {
    const [row] = this.photos()
      .exec<{ mime: string; bytes: ArrayBuffer }>('SELECT mime, bytes FROM photos WHERE key = ?', key)
      .toArray()
    return row ?? null
  }

  async onConnect(connection: Connection, ctx: ConnectionContext) {
    const visitor = await visitorOf(ctx.request)
    connection.setState({ visitor })
    this.setState({ ...this.state, allowance: await this.quota(visitor).peek(Date.now()) })
  }

  @callable()
  async generate(input: GenerateInput): Promise<Run> {
    if (this.state.pending) throw new Error('Still writing your last batch. Give it a moment.')

    // Cutting at SPARK_LIMIT can split an emoji; drop the orphaned half.
    const spark = input.spark
      .trim()
      .slice(0, SPARK_LIMIT)
      .replace(/[\uD800-\uDBFF]$/, '')
    const count = clamp(Math.round(input.count), 1, 5)
    const temperature = clamp(input.temperature, 0.2, 1.3)
    const length = isLength(input.length) ? input.length : DEFAULT_LENGTH
    if (!spark && !input.image) throw new Error('Write a spark or add a photo.')
    const use = await this.take()

    const runId = crypto.randomUUID()
    let imageKey: string | undefined
    let caption: string | undefined

    try {
      if (input.image) {
        const ext = PHOTO_TYPES[input.image.mime]
        if (!ext) throw new Error('Use a PNG, JPEG, WebP or GIF.')
        const bytes = base64ToBytes(input.image.data)
        if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error('That photo is too big. Try a smaller one.')
        imageKey = `${this.name}/${runId}.${ext}`
        this.setPending({ runId, stage: 'captioning', done: 0, total: count, spark })
        this.photos().exec(
          'INSERT OR REPLACE INTO photos (key, mime, bytes) VALUES (?, ?, ?)',
          imageKey,
          input.image.mime,
          bytes.buffer,
        )
        caption = await this.caption(input.image.data, input.image.mime, spark)
      }

      let prompt = caption ?? spark
      let condensed: string | undefined
      if (tweetLength(prompt) > LENGTH_INFO[length].fits) {
        this.setPending({ runId, stage: 'condensing', done: 0, total: count, spark, caption })
        condensed = await this.condense(prompt, length)
        prompt = condensed
      }
      this.setPending({ runId, stage: 'drafting', done: 0, total: count, spark, caption })

      let done = 0
      const results = await Promise.allSettled(
        Array.from({ length: count }, async () => {
          const text = await this.writeChecked(prompt, temperature)
          done += 1
          this.setPending({ runId, stage: 'drafting', done, total: count, spark, caption })
          return text
        }),
      )

      const drafts: Draft[] = results
        .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled' && !!r.value)
        .map((r) => ({ id: crypto.randomUUID(), text: r.value }))

      if (drafts.length === 0) {
        const failure = results.find((r) => r.status === 'rejected')
        throw failure?.status === 'rejected' ? failure.reason : new Error('No drafts came back. Try again.')
      }

      const run: Run = {
        id: runId,
        createdAt: Date.now(),
        spark,
        caption,
        prompt,
        imageKey,
        temperature,
        length,
        condensed,
        drafts,
      }
      const runs = [run, ...this.state.runs]
      this.dropPhotos(runs.slice(MAX_RUNS))
      this.setState({ ...this.state, runs: runs.slice(0, MAX_RUNS), pending: null })
      return run
    } catch (error) {
      if (imageKey) this.photos().exec('DELETE FROM photos WHERE key = ?', imageKey)
      this.setState({ ...this.state, pending: null })
      await this.refund(use)
      throw new Error(describeError(error))
    }
  }

  @callable()
  async regenerate(runId: string, draftId: string): Promise<Draft> {
    const run = this.state.runs.find((r) => r.id === runId)
    if (!run) throw new Error('Those drafts are gone.')
    const use = await this.take()
    try {
      const draft = { id: crypto.randomUUID(), text: await this.writeChecked(run.prompt, run.temperature) }
      this.replaceDraft(runId, draftId, draft)
      return draft
    } catch (error) {
      await this.refund(use)
      throw new Error(describeError(error))
    }
  }

  @callable()
  async shorten(runId: string, draftId: string): Promise<Draft> {
    const run = this.state.runs.find((r) => r.id === runId)
    const old = run?.drafts.find((d) => d.id === draftId)
    if (!run || !old) throw new Error('That draft is gone.')
    const use = await this.take()
    try {
      const target: Length = tweetLength(old.text) > LENGTH_INFO.medium.fits ? 'medium' : 'short'
      const idea = await this.condense(old.text, target)
      const takes = await Promise.all([0, 1].map(() => this.writeChecked(idea, run.temperature)))
      const text = takes.filter(Boolean).sort((a, b) => tweetLength(a) - tweetLength(b))[0]
      if (!text) throw new Error('No shorter take came back.')
      const draft = { id: crypto.randomUUID(), text }
      this.replaceDraft(runId, draftId, draft)
      return draft
    } catch (error) {
      await this.refund(use)
      throw new Error(describeError(error))
    }
  }

  @callable()
  async deleteRun(runId: string) {
    const run = this.state.runs.find((r) => r.id === runId)
    if (run) this.dropPhotos([run])
    this.setState({ ...this.state, runs: this.state.runs.filter((r) => r.id !== runId) })
  }

  @callable()
  async clearHistory() {
    this.dropPhotos(this.state.runs)
    this.setState({ ...this.state, runs: [] })
  }

  private photos() {
    const { sql } = this.ctx.storage
    sql.exec('CREATE TABLE IF NOT EXISTS photos (key TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL)')
    return sql
  }

  private dropPhotos(runs: Run[]) {
    for (const run of runs) {
      if (run.imageKey) this.photos().exec('DELETE FROM photos WHERE key = ?', run.imageKey)
    }
  }

  private quota(visitor: string) {
    return this.env.Quota.getByName(visitor)
  }

  /** Spends one of today's writes for whoever is calling. Rewrite and Shorter count too. */
  private async take() {
    const visitor = (getCurrentAgent().connection?.state as { visitor?: string } | null)?.visitor
    if (!visitor) throw new Error('Reload the page and try again.')
    if ((await this.quota(EVERYONE).spent()) >= (Number(this.env.BUDGET_USD) || 8))
      throw new Error('Sparrow is out of writing for now. Thanks for trying it!')
    const now = Date.now()
    const everyone = await this.quota(EVERYONE).take(now, Number(this.env.DAILY_LIMIT_ALL) || 3000)
    if (!everyone.ok)
      throw new Error(`Sparrow has written all it can for today. Back ${untilReset(everyone.allowance, now)}.`)
    const result = await this.quota(visitor).take(now)
    this.setState({ ...this.state, allowance: result.allowance })
    if (!result.ok) {
      await this.quota(EVERYONE).refund(everyone.day, now)
      throw new Error(`That’s all ${DAILY_LIMIT} for today. More ${untilReset(result.allowance, now)}.`)
    }
    return { visitor, day: result.day }
  }

  /* A write that failed shouldn't cost a turn. */
  private async refund(use: { visitor: string; day: string }) {
    const now = Date.now()
    await this.quota(EVERYONE).refund(use.day, now)
    const allowance = await this.quota(use.visitor).refund(use.day, now)
    this.setState({ ...this.state, allowance })
  }

  private replaceDraft(runId: string, draftId: string, draft: Draft) {
    this.setState({
      ...this.state,
      runs: this.state.runs.map((r) =>
        r.id === runId ? { ...r, drafts: r.drafts.map((d) => (d.id === draftId ? draft : d)) } : r,
      ),
    })
  }

  private setPending(pending: NonNullable<TweetAgentState['pending']>) {
    this.setState({ ...this.state, pending })
  }

  private async writeChecked(prompt: string, temperature: number) {
    const checked = await writeUntilClean(() => this.write(prompt, temperature), prompt)
    if (checked && (checked.tries > 1 || checked.score < 1)) {
      console.log('[sparrow] voice gate', { tries: checked.tries, score: checked.score, flagged: checked.violations })
    }
    return checked?.text ?? ''
  }

  /* Raw token ids over /completions rather than chat, so the writer sees exactly the format it was
     trained on. Chat wraps the prompt differently and changes some drafts. */
  private async write(spark: string, temperature: number) {
    const prompt = writerPrompt(tokenizer(), spark)
    const body = JSON.stringify({
      model: this.env.WRITER_MODEL,
      prompt,
      temperature,
      max_tokens: 240,
      stop_token_ids: [WRITER_STOP],
    })
    for (let attempt = 0; ; attempt++) {
      let response: Response
      try {
        response = await fetch(`${this.env.TINKER_BASE_URL}/completions`, {
          method: 'POST',
          headers: { authorization: `Bearer ${this.env.TINKER_API_KEY}`, 'content-type': 'application/json' },
          body,
          signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
        })
      } catch (error) {
        if (attempt === 2) throw error
        await backoff(attempt)
        continue
      }
      if (response.ok) {
        const reply = (await response.json()) as {
          choices?: { text?: string }[]
          usage?: { prompt_tokens?: number; completion_tokens?: number }
        }
        const raw = reply.choices?.[0]?.text ?? ''
        await this.charge(
          reply.usage?.prompt_tokens ?? prompt.length,
          reply.usage?.completion_tokens ?? tokenizer().encode(raw).length,
        )
        return readReply(raw)
      }
      const detail = (await response.text()).slice(0, 200)
      const retry = response.status === 429 || response.status >= 500
      if (!retry || attempt === 2) throw new Error(`Tinker ${response.status}: ${detail}`)
      await backoff(attempt)
    }
  }

  /* Counts what each writer call cost, so the budget stops Sparrow before the Tinker credit runs out. */
  private async charge(prefill: number, sample: number) {
    try {
      await this.quota(EVERYONE).record(prefill, sample)
    } catch (error) {
      console.error('[sparrow] could not record spend:', error)
    }
  }

  private async condense(note: string, length: Length) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { text } = await generateText({
        model: this.tinker.chatModel(this.env.VISION_MODEL),
        system: CONDENSE_SYSTEM,
        prompt: CONDENSE_PROMPT(note, length),
        temperature: 0.3,
        maxOutputTokens: 4000,
      })
      const idea = text.trim().replace(/^["“]|["”]$/g, '')
      if (idea) return idea
    }
    // Rare: the base model can spend its whole budget thinking. Their own opening words beat no drafts.
    console.log('[sparrow] condensing came back empty, using the opening of the note')
    return trimToFit(note, LENGTH_INFO[length].fits)
  }

  private async caption(data: string, mime: string, note: string) {
    // The base model always reasons first and ignores reasoning_effort, so it needs room before the answer.
    const { text } = await generateText({
      model: this.tinker.chatModel(this.env.VISION_MODEL),
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: note ? MERGE_PROMPT(note) : CAPTION_PROMPT },
            { type: 'file', data, mediaType: mime },
          ],
        },
      ],
      temperature: 0.3,
      maxOutputTokens: 1500,
    })
    const caption = text.trim().replace(/^["“]|["”]$/g, '')
    if (!caption) throw new Error('Couldn’t make out that photo. Try another one.')
    return caption
  }
}

function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min
}

function base64ToBytes(data: string) {
  const bin = atob(data)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

const PHOTO_TYPES: Record<string, string | undefined> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

/* Only a hash of the IP is kept. Everyone behind one address shares a quota until sign-in exists. */
async function visitorOf(request: Request) {
  const ip = networkOf(request.headers.get('cf-connecting-ip') ?? 'local')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sparrow:${ip}`))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

let h200k: H200k | undefined
const tokenizer = () => (h200k ??= new H200k(vocabulary))

function backoff(attempt: number) {
  return new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt * (0.75 + Math.random() / 2)))
}

/* Users see plain words; the technical cause goes to the server log for whoever runs Sparrow. */
function describeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  console.error('[sparrow] writing failed:', message)
  const status = (error as { statusCode?: number } | null)?.statusCode
  if (status === 429 || /^Tinker 429\b|too many requests|rate limit/i.test(message))
    return 'Lots of people are writing right now. Try again in a moment.'
  return 'Sparrow couldn’t write that one. Try again in a bit.'
}
