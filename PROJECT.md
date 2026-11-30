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
4. **Insights** — canonical keywords light up as chips in the Insights panel and as inline highlights in the transcript the instant they're spoken; checkpoints tick off in the Checklist. Vernacular explanations add a **"Say it like this"** English bridge card asking the user to re-say it canonically.
5. **Barge-in** — VAD detects hedging/pauses; examiner interrupts (Placement mode tighter than Viva).
6. **Scorecard** — keyword hit rate, filler count, hesitation pauses, per-checkpoint coverage.
7. **Flash-Grill** — 3-minute rapid-fire loop re-drilling every missed term.

## Screen layout (all modes)
One screen, no page scroll. The layout is identical in Viva and Placement; only the theme changes.
```
┌──────────────────────────────────────────────────────────────┐
│ Grill · Free      Viva | Placement (Pro)     LIVE · Language │
├──────────────┬──────────────────────────────┬────────────────┤
│ Checklist    │ Conversation                 │ Insights       │
│ checkpoints  │ examiner & you lines         │ keyword chips  │
│ tick off as  │ lyric reveal,                │ highlights &   │
│ you cover    │ particles as lines           │ notes feed     │
│ them         │ scroll off the top           │                │
├──────────────┴──────────────────────────────┴────────────────┤
│  tick dial + mic button   end / secondary   status           │
└──────────────────────────────────────────────────────────────┘
```
- **TopBar:** logo, plan badge, Viva | Placement mode switch, live status and the language picker.
- **Checklist (left):** an animated to-do of the rubric's checkpoints. A checkpoint ticks off once half its keywords are hit, and a dot marks the checkpoint the examiner is probing.
- **Conversation (center):** the only auto-scrolling area. It follows the newest line until you scroll up ("Jump to latest"). Lines reveal word by word, Apple-Music-style, and a line that rises past the top edge breaks into particles. Setup (upload), the scorecard and Flash-Grill take over this cell.
- **Insights (right):** keyword chips (not yet said, just said, verified, flagged as misused), then a "Highlights & notes" feed. During Flash-Grill and the scorecard it shows the targets or the terms to revise instead.
- **Voice dock (bottom):** tick dial and mic button, with end and status.
- **Siri-style glow:** a glowing screen edge while the examiner or you are speaking.
- **Below 960px:** the Checklist and Insights panels become drawers, opened from chips under the TopBar.

## Stack (decided)
| Concern | Choice |
|---|---|
| Speech-to-text | Sarvam AI **Saaras** streaming (WebSocket) |
| Text-to-speech | Sarvam AI **Bulbul** streaming (WebSocket) |
| LLM | **DeepSeek V4.1 Flash via Sarvam Token Factory** (`deepseekv4.1-flash-1017-interactive`, thinking off), streamed; same `SARVAM_API_KEY` |
| Web app | Next.js (App Router) + TypeScript + plain CSS (CSS Modules and global tokens) |
| Realtime relay | Node WebSocket server (proxies Sarvam STT/LLM/TTS, keeps the API key server-side) |
| VAD | Client-side energy VAD (adaptive noise floor, hangover) + Sarvam speech start/end events |

## Visual identity
Soft, minimal, premium: frosted-glass bento cards on a slowly drifting lavender/pink/peach mesh, soft neumorphic pills and circles for controls, dot-matrix numerals, and spring motion throughout. Viva is light lavender glass; Placement switches to deep indigo night glass with a hot-pink accent, re-theming the same tokens. The earlier Y2K/pixel look is retired. Full UI contract: [DESIGN.md](DESIGN.md).

## Multilingual
- **Listens in any mix.** Saaras v4 runs with language auto-detect, so students can answer in English, Hinglish, Kanglish, Tanglish or other code-mixed speech. The detected language is sticky, so one stray utterance does not flip it.
- **Speaks in the student's language.** Coaching and explanations are voiced in the detected language (the default, "Mirror my language") or one picked in the TopBar. The examiner speaks 11 languages (English plus 10 Indian languages) in native script. The picker locks during a session and applies from the next one.
- **Stays English where it matters.** Canonical technical terms, the question (a full English sentence) and the English bridge stay English in every language.

## Success metrics
- Viva → Placement conversion rate (the whole point of the free tier).
- Round-trip latency (end of user speech → first examiner audio) < ~1.2 s p50.
- Session-over-session keyword hit-rate improvement.
- Weekly active students during semester practical season.

## Docs
- [PRD.md](PRD.md) — product requirements
- [SPEC.md](SPEC.md) — technical spec (the build follows this)
- [docs/API_REFERENCE.md](docs/API_REFERENCE.md) — verified Sarvam API notes
