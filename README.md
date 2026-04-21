# Suno Prompt Studio (OpenRouter)

Single-page **Suno Prompt Studio** ported off Poe: the UI lives in `public/studio.html`, and all LLM calls go through a Next.js route handler that proxies [OpenRouter](https://openrouter.ai/) so your API key stays on the server.

## Local setup

```bash
cd suno-prompt-studio
cp .env.example .env.local
# Edit .env.local — set OPENROUTER_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app is embedded as a full-page iframe loading `/studio.html`.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENROUTER_API_KEY` | Yes | OpenRouter API key |
| `OPENROUTER_MODEL_FAST` | No | Model for short JSON / routing tasks (default: `google/gemini-2.0-flash-001`) |
| `OPENROUTER_MODEL_MAIN` | No | Model for full lyrics / album generation (default: `anthropic/claude-sonnet-4.5`) |
| `OPENROUTER_SITE_URL` | No | Public site URL sent to OpenRouter as `HTTP-Referer` |

## Deploy to Vercel

1. Push this repo to GitHub.
2. In [Vercel](https://vercel.com), import the repository.
3. Add **Environment Variables**: at minimum `OPENROUTER_API_KEY`. Optionally set `OPENROUTER_MODEL_FAST`, `OPENROUTER_MODEL_MAIN`, and `OPENROUTER_SITE_URL` to your production URL.
4. Deploy. No extra build settings are required (default Next.js).

## Regenerating `public/studio.html`

If you update the HTML in Cursor’s transcript or replace the source file, you can re-run:

```bash
node scripts/extract-and-patch.mjs [path-to-transcript.jsonl]
```

The default path points at this machine’s agent transcript that contained the original Poe export. Adjust the path if needed. The script strips Poe model tags, injects the OpenRouter `fetch` shim, and rewrites Poe API calls.

## License

Use and modify for your own projects. Third-party content in the studio (artist names, etc.) is informational only.
