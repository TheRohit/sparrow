# Kindling

Turn a rough thought, or a photo, into tweet drafts that read like a person typed them.

Kindling runs [Inkling-2-Mini-tweet-v5](https://huggingface.co/poseljacob/Inkling-2-Mini-tweet-v5), a LoRA writer trained on real tweets and served on [Tinker](https://tinker-docs.thinkingmachines.ai/). Images go through the base Inkling-2-Mini vision model first, which turns the picture (plus an optional note) into a spark for the writer.

## Layout

- `web/` is the app: TanStack Start on Cloudflare Workers, a Durable Object agent (Agents SDK) that keeps history, R2 for uploaded images, and the AI SDK talking to Tinker's OpenAI-compatible endpoint. The UI uses shadcn, ui-sdk and the [Allo](https://allo.joshpuckett.me) typeface.
- `tweet.py` is a small CLI that calls the same writer with the `tinker` Python SDK.

## Run the app

```sh
cd web
npm install
echo 'TINKER_API_KEY=<your key>' > .dev.vars
npm run dev
```

Open http://localhost:3000.

## Deploy

```sh
cd web
npx wrangler r2 bucket create kindling-images
npx wrangler secret put TINKER_API_KEY
npm run deploy
```

## CLI

```sh
export TINKER_API_KEY=<your key>
uv run tweet.py "shipped the new onboarding flow, signups up 30% in a week"
```

## Credits

Allo by Josh Puckett, SIL Open Font License 1.1 (`web/public/fonts/Allo-OFL.txt`).
