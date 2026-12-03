<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/brand/lockup-dark.svg">
    <img src="web/brand/lockup.svg" alt="Sparrow" width="320">
  </picture>
</p>

<p align="center"><b>Rough thought in. Real tweet out.</b><br>
<a href="https://sparrow.rohitm.dev">sparrow.rohitm.dev</a> · <a href="https://github.com/TheRohit/sparrow">GitHub</a></p>

![Sparrow writing three drafts from one line about an onboarding launch](docs/screenshot.png)

Sparrow takes half a sentence, a long rant, or a photo, and hands back tweets that sound like a person typed them, not a brand account. It never posts anything. You copy the one you like.

The writing comes from [Inkling-2-Mini-tweet-v5](https://huggingface.co/poseljacob/Inkling-2-Mini-tweet-v5), a small LoRA trained on real tweets and served on [Tinker](https://thinkingmachines.ai/tinker/). Most of the work in this repo went into feeding that model exactly what it expects and keeping its quirks out of the user's way.

## What happens when you press Write

```
spark or photo
  │
  ├─ photo?            Inkling 2 Mini (free tier) describes it as a rough 8–18 word idea
  ├─ too long?         Inkling 2 Mini (free tier) boils it down to the length you picked
  │
  ├─ writer LoRA       raw token ids → Tinker /completions, one call per draft
  ├─ voice gate        regex checks for AI tells and invented facts; up to 3 tries, keeps the best
  │
  └─ drafts            saved to your history in a Durable Object
```

## Things that weren't obvious

**The writer ignores length instructions.** It was trained only on 8–18 word sparks and writes about as long as whatever it's given. Paste a 300-word post and you get a 300-word post back. The Length dial works by condensing the note first with the base model, then handing the short version to the writer. "Shorter" on a draft does the same thing to the draft. The base model thinks for thousands of tokens unless told `Reasoning: low`. With that it's about 4× faster and rarely comes back empty. When it does come back empty, Sparrow falls back to the opening of the note instead of failing.

**Tinker's chat endpoint isn't the training format.** It wraps messages in slightly different special tokens than the `tml_v0` renderer the LoRA was trained with. Usually that makes no difference, but it changed some drafts. So Sparrow builds the exact training prompt itself and sends token ids to `/completions`. That needed Inkling's `h200k` tokenizer, which ships only as a compiled Python extension (Apache-2.0, but no source published). Python Workers run on WebAssembly and can't load compiled extensions. [`web/src/lib/h200k.ts`](web/src/lib/h200k.ts) is a TypeScript port: the o200k split pattern plus the same backtracking BPE the native code uses, which differs from tiktoken's greedy merge on a handful of tokens. It matched the native tokenizer on about 6 million strings with no mismatches. Temperature-0 drafts are now identical to the official Python path.

**The voice gate is the training filter, reused.** [`web/src/lib/voice-gate.ts`](web/src/lib/voice-gate.ts) ports `voice_gate_v5.py` from the model's training run. It flags things like "not X, it's Y", em dashes, hashtags, and numbers, @handles or URLs that the spark never mentioned. Its results match the Python on 62 recorded cases. A flagged draft gets rewritten, up to 3 tries.

**Nothing on Cloudflare can send a bill.** The app runs on the Workers Free plan, where going over a limit fails instead of charging. R2 is deliberately not used, because its overages are billed. Photos live in each visitor's Durable Object SQLite instead.

## Limits and cost

| Guard | Value |
|---|---|
| Per visitor | 10 actions a day (Write, Rewrite and Shorter each count), keyed by a SHA-256 of the IP, IPv6 per /64 |
| Whole site | `DAILY_LIMIT_ALL` in `web/wrangler.jsonc`, 3,000 a day |
| Budget | `BUDGET_USD`, $8 in total. Every writer call adds its real token count, priced at Tinker's rates. Once it reaches $8, writing stops |
| Photos | PNG, JPEG, WebP or GIF, up to 1.5 MB, served with `nosniff` and a sandbox CSP |
| Notes | 3,000 characters |

A failed write doesn't use up a turn. Counts reset at midnight UTC, and the page shows how many are left.

Only the writer costs money: $0.15 per million tokens in and $0.50 per million out. Captions and condensing use Inkling 2 Mini's free tier. A draft is about 185 tokens in and 30 out, roughly **$0.00004**, so the $8 budget covers about 185,000 drafts. At the 3,000-a-day cap that's about $0.50 a day with normal use, and at most about $6.75 a day if every action hits the worst case. The budget is the hard stop either way.

## Layout

```
web/
  src/agents/tweet-agent.ts   the Durable Object: pipeline, history, photos, quota checks
  src/agents/quota.ts         daily counters, one per visitor plus one for everyone
  src/lib/h200k.ts            tokenizer port      (data: h200k.bin)
  src/lib/writer.ts           exact tml_v0 prompt and reply parsing
  src/lib/voice-gate.ts       voice_gate_v5 port
  src/components/             UI, built on ui-sdk
  scripts/build-h200k.py      regenerates h200k.bin and the tokenizer test cases
tweet.py                      the same writer from Python, via the tinker SDK
```

## Run it

```sh
cd web
bun install
echo 'TINKER_API_KEY=…' > .dev.vars
bun run dev            # http://localhost:3000
bun run test           # vitest: UI, quota, voice gate, tokenizer parity
```

Deploy:

```sh
bunx wrangler secret put TINKER_API_KEY
bun run deploy
```

`WRITER_MODEL` in `wrangler.jsonc` points at a copy of the checkpoint in this project's own Tinker account, so it keeps working even if the original is deleted.

To rebuild the tokenizer data, run this from the repo root. It needs the `.venv` from `uv sync`, which has `tml_renderers`:

```sh
.venv/bin/python -I web/scripts/build-h200k.py
```

`h200k.bin` is exported from Thinking Machines' Apache-2.0 `tml-renderers`. Its notices are in [`h200k.NOTICE.md`](web/src/lib/h200k.NOTICE.md).

## Credits

- Writer model and the original voice gate: [poseljacob/Inkling-2-Mini-tweet-v5](https://huggingface.co/poseljacob/Inkling-2-Mini-tweet-v5) (MIT), on Thinking Machines' Inkling 2 Mini.
- Tokenizer data: [tml-renderers](https://tinker-docs.thinkingmachines.ai/cookbook/inkling/tml-renderers/), © Thinking Machines Lab, Apache-2.0. The backtracking BPE follows GitHub's [`bpe` crate](https://github.com/github/rust-gems/tree/main/crates/bpe) (MIT).
- Type: Allo by [Josh Puckett](https://joshpuckett.me), based on [Inter](https://github.com/rsms/inter), SIL Open Font License.
- Emoji: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, MIT.
- Components: [ui-sdk](https://ui-sdk.dev).
- Hero design inspired by Raufan's [The Weekend Project](https://vibrant.design/feed/3778iq5-the-weekend-project-waitlist): the tappable highlighted words and the row of app icons.
