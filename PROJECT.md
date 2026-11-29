# Project: Viva → Placement Defense Simulator

> Working name: **Grill** (placeholder — rename freely)

## One-liner
A real-time, voice-native adversarial examiner that helps Indian students turn code-switched explanations (Hinglish, Kanglish, Tanglish, etc.) into high-scoring English technical answers — first for college lab vivas (free hook), then for placement / resume interviews (core paid product).

## The problem
- Indian engineering students often *understand* their code and projects but explain them in a mix of English and their regional language.
- Examiners (lab viva) and interviewers (placements) score on **canonical English terminology** — "time complexity", "foreign key", "race condition" — not on understanding expressed vernacularly.
- Students rarely get to rehearse against a pushy, interrupting examiner before the real thing. Mock interviews are expensive, scarce and not tied to *their own* lab manual or resume.

## The product, in two tiers

### 1. Lab Viva Mode — free hook (freemium)
- For semester practicals. Upload a lab manual PDF / code file / experiment write-up.
- Examiner asks viva-style questions about the experiment, is firm but forgiving.
- Goal: build habit + trust. Students use it every semester → they're already on the platform when placement season arrives.
- Free tier limits: e.g. N sessions/day, Viva mode only, basic scorecard.

### 2. Placement Grill Mode — main product (paid)
- Upload resume, GitHub README, project code.
- Adversarial interviewer: probes depth, catches bluffing, interrupts hedging (tight ~250 ms VAD endpointing → barge-in).
- Full diagnostic scorecard + Flash-Grill re-drill loop + session history.

### Mode switcher
A single, prominent segmented toggle at the top — modeled on the ChatGPT ↔ Codex switcher — flipping between **Viva** (free) and **Placement** (Pro badge). Switching changes the examiner persona, VAD tightness, rubric generator prompt and accent color hints, but the screen layout stays identical so the free → paid transition feels seamless.

## Core loop
1. **Ingest** — upload PDF / code / README / resume → server parses into a **deterministic JSON rubric**: canonical keywords, conceptual checkpoints, adversarial follow-up probes.
2. **Pin** — rubric is pinned at the top of the LLM system prompt (byte-stable prefix → maximizes KV prefix caching).
3. **Duplex voice** — mic audio streams to **Sarvam Saaras** (streaming ASR, code-switched Indic) → transcript → **DeepSeek V4.1 Flash via Sarvam Token Factory** (`deepseekv4.1-flash-1017-interactive`, non-thinking, `max_tokens: 100`) → streams a JSON UI-state header *first* (`hit_keywords`, `flagged_keywords`, `english_bridge`) then short examiner speech → **Sarvam Bulbul** streaming TTS back to the user.
4. **HUD** — canonical keywords sit on screen; each gets an animated highlighter stroke the instant it's spoken. Vernacular explanations pop an **English keyword-bridge card** asking the user to re-say it canonically.
5. **Barge-in** — VAD detects hedging/pauses; examiner interrupts (Placement mode tighter than Viva).
6. **Scorecard** — keyword hit rate, filler count, hesitation pauses, per-checkpoint coverage.
7. **Flash-Grill** — 3-minute rapid-fire loop re-drilling every missed term.

## Screen layout (all modes)
```
┌──────────────────────────────────────────────┐
│  logo        [ Viva | Placement ⚡Pro ]   ⋯   │  ← top: mode switcher
├──────────────────────────────────────────────┤
│                                              │
│      rubric keyword chips (highlight live)   │
│      live transcript w/ inline highlights    │  ← center: HUD, transcript,
│      english-bridge card / examiner line     │     bridge cards, scorecard
│                                              │
├──────────────────────────────────────────────┤
│        ◉ voice orb / waveform   🎤  ⏹        │  ← bottom: voice dock
└──────────────────────────────────────────────┘
```

## Stack (decided)
| Concern | Choice |
|---|---|
| Speech-to-text | Sarvam AI **Saaras** streaming (WebSocket) |
| Text-to-speech | Sarvam AI **Bulbul** streaming (WebSocket) |
| LLM | **DeepSeek V4.1 Flash via Sarvam Token Factory** (`deepseekv4.1-flash-1017-interactive`, thinking off), streamed; same `SARVAM_API_KEY` |
| Web app | Next.js (App Router) + TypeScript + Tailwind |
| Realtime relay | Node WebSocket server (proxies Sarvam STT/LLM/TTS, keeps the API key server-side) |
| VAD | Client-side (Silero/WebRTC VAD in browser) + Sarvam VAD signals |

## Visual identity
Stark, high-contrast examiner HUD: `#000000` bg, `#FFFFFF` text, `#FFE853` highlighter yellow, `#4ECDC4` verified cyan, `#FF6B6B` alert coral. Exact style direction chosen via the design-selector before UI build.

## Success metrics
- Viva → Placement conversion rate (the whole point of the free tier).
- Round-trip latency (end of user speech → first examiner audio) < ~1.2 s p50.
- Session-over-session keyword hit-rate improvement.
- Weekly active students during semester practical season.

## Docs
- [PRD.md](PRD.md) — product requirements
- [SPEC.md](SPEC.md) — technical spec (the build follows this)
- [docs/API_REFERENCE.md](docs/API_REFERENCE.md) — verified Sarvam API notes
