# Grill: Viva → Placement Defense Simulator

A real-time, voice-first examiner for Indian engineering students. You explain your lab experiment or project out loud; it grills you, highlights the canonical English terms you hit, and flags the ones you bluff or only say in Hinglish, Kanglish or Tanglish.

- **Lab Viva (free):** the hook. Practise your semester practical with a firm but fair examiner.
- **Placement Grill (Pro):** the paid product. An adversarial senior interviewer on your resume and project. Tight endpointing, barge-in on hedging, full scorecard and Flash-Grill re-drill.

## Features

- Live voice duplex: mic → streaming speech-to-text → examiner speech, with barge-in.
- Keyword insights: rubric keywords light up as you say them (Insights panel), canonical terms are highlighted in the conversation, and misused terms are flagged.
- Checklist: rubric checkpoints tick off as you cover them.
- English bridge cards: when you explain in vernacular, a "Say it like this" card shows how to say it in canonical English.
- Multilingual: listens to English and code-mixed speech (Hinglish, Kanglish, Tanglish and more) with language auto-detect. The examiner replies in your detected language or one you pick in the language picker (11 languages, native script). Technical terms stay English.
- Rubric from your material: upload a lab manual, code, README or resume (PDF, code, `.md` or pasted text) to build a rubric. Built-in demo rubrics for both modes work with no upload.
- Scorecard: weighted keyword hit rate, checkpoint coverage, filler words, hesitation pauses.
- Flash-Grill: a 3-minute rapid-fire re-drill of the terms you missed.

## Stack

Sarvam only. The one vendor key lives on the relay.

| Concern | Service |
|---|---|
| Speech-to-text | Saaras v4 (realtime WebSocket, code-mixed, language auto-detect) |
| LLM | DeepSeek V4.1 Flash via Sarvam Token Factory (`deepseekv4.1-flash-1017-interactive`, thinking off, `max_tokens` 100, streamed) |
| Text-to-speech | Bulbul v4-flash (streaming WebSocket) |

Web app: Next.js (App Router), TypeScript, plain CSS (CSS Modules). Relay: Node `ws` server.

## Architecture

```
Browser (Next.js, :3000)                      Relay server (Node, :8787)
┌──────────────────────────┐   WS /session   ┌──────────────────────────────┐
│ Mic → AudioWorklet 16k   │ ──PCM16 bin───▶ │ SessionController            │
│ VAD (client, barge-in)   │ ──JSON ctrl───▶ │  ├─ Saaras v4 STT (WS)       │──▶ Sarvam
│ Checklist/Conv/Insights  │ ◀──JSON evts─── │  ├─ TurnEngine               │
│ Player (gapless PCM)     │ ◀──TTS bin───── │  │   └─ DeepSeek V4.1 Flash  │──▶ Sarvam
│ Scorecard / Flash-Grill  │                 │  │       (header + speech)   │
└──────────────────────────┘   HTTP /api/*   │  └─ Bulbul v4-flash TTS (WS) │──▶ Sarvam
                              ─────────────▶ │ RubricService (PDF→text→LLM) │
                                             └──────────────────────────────┘
```

The browser never talks to Sarvam directly. One WebSocket per session carries binary audio and JSON events.

## Setup

Requires Node.js 20+ and a Sarvam API key.

```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env
# set SARVAM_API_KEY in .env
npm run dev
```

- Web app: http://localhost:3000
- Relay: http://localhost:8787 (`/health`)

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Web (Next.js) and relay (tsx watch) together |
| `npm run dev:web` | Web only |
| `npm run dev:relay` | Relay only |
| `npm run build` | Production build of the web app |
| `npm start` | Serve the built web app and run the relay |
| `npm run typecheck` | Typecheck the web app and the server |
| `npm test` | Unit tests plus the end-to-end test against a mock Sarvam |

## Folder layout

```
shared/     protocol, rubric, languages   types shared by web and relay
server/     Node relay                    STT/TTS/LLM clients, session, rubrics, prompts
src/        Next.js App Router frontend   components, audio libs, store
public/     pcm-worklet.js                audio worklet
docs/       API_REFERENCE.md              verified Sarvam API notes
```

Full layout: SPEC §2.

## Deploy / Run

### 1. Local, one command (Docker)

```bash
docker compose up --build
```

Open http://localhost:3000 (relay on :8787, `/health`). Works with no `.env` and no keys; voice shows "key not set". To enable voice, `cp .env.example .env`, set `SARVAM_API_KEY`, and re-run.

### 2. Relay on Fly.io

```bash
# install flyctl, then `fly auth login`
# edit `app` in fly.toml (or use `fly launch --no-deploy --copy-config`)
fly secrets set SARVAM_API_KEY=... RELAY_ALLOWED_ORIGINS=https://<project>.pages.dev
fly deploy --ha=false
curl https://<app>.fly.dev/health
```

- `--ha=false` keeps a single machine: rubrics are held in memory, and a second machine would double the cost.
- Fly's Free plan includes $5/month of usage; going over bills the whole month. Keep one machine and no volumes.
- Region is `sin` (Mumbai is not available).

### 3. Frontend on Cloudflare Pages

- Build command: `npx next build`, output directory: `out`
- Environment variables: `STATIC_EXPORT=1`, `NEXT_PUBLIC_RELAY_URL=wss://<app>.fly.dev`, `NEXT_PUBLIC_RELAY_HTTP=https://<app>.fly.dev`, `NODE_VERSION=22`
- Then add the resulting `https://<project>.pages.dev` to the relay: `fly secrets set RELAY_ALLOWED_ORIGINS=https://<project>.pages.dev`

## Docs

- [PROJECT.md](PROJECT.md): product overview and core loop
- [PRD.md](PRD.md): product requirements and acceptance criteria
- [SPEC.md](SPEC.md): technical spec (the build follows this)
- [DESIGN.md](DESIGN.md): UI contract (soft glass / bento design system)
- [docs/API_REFERENCE.md](docs/API_REFERENCE.md): Sarvam API notes
