# Grill: Viva → Placement Defense Simulator

A real-time, voice-first examiner for Indian engineering students. You explain your lab experiment or project out loud; it grills you, highlights the canonical English terms you hit, and flags the ones you bluff or only say in Hinglish, Kanglish or Tanglish.

- **Lab Viva (free):** the hook. Practise your semester practical with a firm but fair examiner.
- **Placement Grill (Pro):** the paid product. An adversarial senior interviewer on your resume and project. Tight endpointing, barge-in on hedging, full scorecard and Flash-Grill re-drill.

## Features

- Live voice duplex: mic → streaming speech-to-text → examiner speech, with barge-in.
- Keyword HUD: canonical terms light up as you say them; misused terms flash.
- English bridge cards: when you explain in vernacular, the app shows how to say it in canonical English.
- Rubric from your material: upload a lab manual, code, README or resume (PDF, code, `.md` or pasted text) to build a rubric. Built-in demo rubrics for both modes work with no upload.
- Scorecard: weighted keyword hit rate, checkpoint coverage, filler words, hesitation pauses.
- Flash-Grill: a 3-minute rapid-fire re-drill of the terms you missed.

## Stack

Sarvam only. The one vendor key lives on the relay.

| Concern | Service |
|---|---|
| Speech-to-text | Saaras v4 (realtime WebSocket, code-mixed) |
| LLM | DeepSeek V4.1 Flash via Sarvam Token Factory (`deepseekv4.1-flash-1017-interactive`, thinking off, `max_tokens` 100, streamed) |
| Text-to-speech | Bulbul v4-flash (streaming WebSocket) |

Web app: Next.js (App Router), TypeScript, Tailwind. Relay: Node `ws` server.

## Architecture

```
Browser (Next.js, :3000)                      Relay server (Node, :8787)
┌──────────────────────────┐   WS /session   ┌──────────────────────────────┐
│ Mic → AudioWorklet 16k   │ ──PCM16 bin───▶ │ SessionController            │
│ VAD (client, barge-in)   │ ──JSON ctrl───▶ │  ├─ Saaras v4 STT (WS)       │──▶ Sarvam
│ HUD / Transcript / Cards │ ◀──JSON evts─── │  ├─ TurnEngine               │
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

## Folder layout

```
shared/     protocol.ts, rubric.ts        types shared by web and relay
server/     Node relay                    STT/TTS/LLM clients, session, rubrics, prompts
src/        Next.js App Router frontend   components, audio libs, store
public/     pcm-worklet.js                audio worklet
docs/       API_REFERENCE.md              verified Sarvam API notes
```

Full layout: SPEC §2.

## Docs

- [PROJECT.md](PROJECT.md): product overview and core loop
- [PRD.md](PRD.md): product requirements and acceptance criteria
- [SPEC.md](SPEC.md): technical spec (the build follows this)
- [DESIGN.md](DESIGN.md): UI contract (Y2K Desktop style)
- [docs/API_REFERENCE.md](docs/API_REFERENCE.md): Sarvam API notes
