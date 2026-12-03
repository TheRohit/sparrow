import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { Agent, callable } from 'agents'
import { generateText } from 'ai'

import type {
  Draft,
  GenerateInput,
  Run,
  TweetAgentState,
} from '#/lib/types'

const WRITER_SYSTEM =
  'Turn a short rough spark into a tweet that sounds completely like a real person typing on X. ' +
  'Keep it sharp, direct, and natural — never like a marketer, AI assistant, or LinkedIn post. ' +
  'Stay faithful to the actual point and facts in the spark without inventing numbers, models, URLs, or @handles. ' +
  "Hard rules: no 'not X, it's Y' antithesis, no 'The #1 reason...', 'What if you...', 'Why? Because...', " +
  "'Here's how...', 'Fix:', em-dashes, or hashtags. Output only the tweet."

const CAPTION_PROMPT =
  'Describe this image as a rough tweet idea in one short sentence of 8 to 18 words. ' +
  'Mention any visible text. No hashtags, no emoji. Output only the sentence.'

const MERGE_PROMPT = (note: string) =>
  `Here is someone's rough note for a tweet: "${note}". ` +
  'Using the image as context, rewrite the note as one rough tweet idea of 8 to 18 words. ' +
  'Keep their point and wording where you can, and add only what the image makes clear. ' +
  'No hashtags, no emoji. Output only the sentence.'

const MAX_RUNS = 40
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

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

  @callable()
  async generate(input: GenerateInput): Promise<Run> {
    if (this.state.pending) throw new Error('Already generating. Wait for it to finish.')

    const spark = input.spark.trim().slice(0, 600)
    const count = clamp(Math.round(input.count), 1, 5)
    const temperature = clamp(input.temperature, 0.2, 1.3)
    if (!spark && !input.image) throw new Error('Write a spark or add an image.')

    const runId = crypto.randomUUID()
    let imageKey: string | undefined
    let caption: string | undefined

    try {
      if (input.image) {
        const bytes = base64ToBytes(input.image.data)
        if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error('Image is over 2 MB.')
        imageKey = `${this.name}/${runId}.${extFor(input.image.mime)}`
        this.setPending({ runId, stage: 'captioning', done: 0, total: count, spark })
        await this.env.IMAGES.put(imageKey, bytes, {
          httpMetadata: { contentType: input.image.mime },
        })
        caption = await this.caption(input.image.data, input.image.mime, spark)
      }

      const prompt = caption ?? spark
      this.setPending({ runId, stage: 'drafting', done: 0, total: count, spark, caption })

      let done = 0
      const results = await Promise.allSettled(
        Array.from({ length: count }, async () => {
          const text = await this.write(prompt, temperature)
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
        throw failure?.status === 'rejected' ? failure.reason : new Error('The model returned nothing.')
      }

      const run: Run = {
        id: runId,
        createdAt: Date.now(),
        spark,
        caption,
        prompt,
        imageKey,
        temperature,
        drafts,
      }
      this.setState({ runs: [run, ...this.state.runs].slice(0, MAX_RUNS), pending: null })
      return run
    } catch (error) {
      if (imageKey) await this.env.IMAGES.delete(imageKey)
      this.setState({ ...this.state, pending: null })
      throw new Error(describeError(error))
    }
  }

  @callable()
  async regenerate(runId: string, draftId: string): Promise<Draft> {
    const run = this.state.runs.find((r) => r.id === runId)
    if (!run) throw new Error('That run is gone.')
    try {
      const draft = { id: crypto.randomUUID(), text: await this.write(run.prompt, run.temperature) }
      this.setState({
        ...this.state,
        runs: this.state.runs.map((r) =>
          r.id === runId
            ? { ...r, drafts: r.drafts.map((d) => (d.id === draftId ? draft : d)) }
            : r,
        ),
      })
      return draft
    } catch (error) {
      throw new Error(describeError(error))
    }
  }

  @callable()
  async deleteRun(runId: string) {
    const run = this.state.runs.find((r) => r.id === runId)
    if (run?.imageKey) await this.env.IMAGES.delete(run.imageKey)
    this.setState({ ...this.state, runs: this.state.runs.filter((r) => r.id !== runId) })
  }

  @callable()
  async clearHistory() {
    const keys = this.state.runs.flatMap((r) => (r.imageKey ? [r.imageKey] : []))
    if (keys.length) await this.env.IMAGES.delete(keys)
    this.setState({ ...this.state, runs: [] })
  }

  private setPending(pending: NonNullable<TweetAgentState['pending']>) {
    this.setState({ ...this.state, pending })
  }

  private async write(prompt: string, temperature: number) {
    const { text } = await generateText({
      model: this.tinker.chatModel(this.env.WRITER_MODEL),
      system: WRITER_SYSTEM,
      prompt,
      temperature,
      maxOutputTokens: 240,
    })
    return text.trim()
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
    if (!caption) throw new Error('Could not read the image. Try another one.')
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

function extFor(mime: string) {
  return { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[mime] ?? 'img'
}

function describeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  if (/402|billing/i.test(message)) return 'Tinker blocked the request: check your Tinker balance.'
  if (/401|unauthorized|api key/i.test(message)) return 'Tinker rejected the API key.'
  if (/429|rate/i.test(message)) return 'Tinker is rate limiting. Try again in a moment.'
  return message
}
