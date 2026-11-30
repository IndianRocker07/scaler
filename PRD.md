# PRD — Viva → Placement Defense Simulator

Status: Draft v1 · 2026-11-29

## 1. Goals
| # | Goal | Measure |
|---|---|---|
| G1 | Hook students with a genuinely useful free Lab Viva tool | ≥3 viva sessions / active user / semester |
| G2 | Convert to the paid Placement Grill mode | Viva → Placement trial conversion |
| G3 | Feel real-time, like a human examiner | p50 end-of-speech → first audio < 1.2 s |
| G4 | Measurably improve English technical articulation | Keyword hit-rate up across sessions |

## 2. Non-goals (v1)
- Mobile native apps (responsive web only).
- Payments / auth integration beyond a stubbed plan flag (`free` | `pro`).
- Multi-user / proctoring / recording sharing.
- Languages beyond what Sarvam Saaras supports.

## 3. Users
- **Priya, 2nd-year CSE (Viva)** — explains DBMS lab in Kannada-English. Wants to not freeze in front of the external examiner next week.
- **Arjun, final-year (Placement)** — strong project, weak articulation in Hinglish; gets grilled on "why Redis?" and bluffs.

## 4. Features & requirements

### F1. Mode switcher (top bar)
- Segmented toggle: `Viva` | `Placement ⚡Pro`, ChatGPT/Codex-switcher style (pill with sliding active indicator).
- Viva is default and free. Placement is selectable; for `free` plan users it opens an upgrade sheet (for v1 a "Start Pro trial" button that flips the local plan flag).
- Switching mid-session is disabled; switching before session swaps persona, VAD config, rubric prompt.
- **AC:** toggle animates < 200 ms; mode persists in localStorage; layout does not shift.

### F2. Source ingest → rubric
- Inputs: PDF (lab manual / resume), code file (`.c .cpp .py .java .js .ts .sql` etc.), README `.md`, or pasted text.
- Server extracts text (PDF → text), calls the Sarvam LLM once (non-streamed, JSON output) to build the rubric.
- Rubric JSON (deterministic: keys sorted, temperature 0, normalized keywords lowercase-canonical):
  ```json
  {
    "title": "...", "mode": "viva|placement",
    "keywords": [{"id":"k1","canonical":"time complexity","aliases":["big o","complexity"],"weight":2}],
    "checkpoints": [{"id":"c1","concept":"...","keywords":["k1","k3"]}],
    "probes": [{"id":"p1","trigger":"c1","question":"...","adversarial":true}]
  }
  ```
- Viva: 8–15 keywords, 4–6 checkpoints, 6–10 probes. Placement: 12–20 / 5–8 / 10–15, more adversarial probes.
- A built-in **demo rubric** per mode so the app works with zero upload.
- **AC:** same input → byte-identical rubric JSON (cached by content hash).

### F3. Real-time duplex voice
- Mic → 16 kHz PCM → server relay → Sarvam Saaras streaming ASR (code-mixed).
- Partial transcripts stream to the UI; final segments trigger an LLM turn.
- LLM: DeepSeek V4.1 Flash via Sarvam Token Factory (`deepseekv4.1-flash-1017-interactive`), thinking off (`reasoning_effort: "none"`), `max_tokens: 100`, streamed. Output protocol:
  1. First line: JSON header `{"hit_keywords":[],"flagged_keywords":[],"english_bridge":""}`
  2. Then examiner speech: 1–2 short, punchy clauses.
- Header is parsed the moment its closing brace arrives → Insights and Checklist update before speech starts.
- Speech clauses stream to Sarvam Bulbul TTS → audio chunks played gaplessly.
- **Barge-in:** if the user starts speaking while TTS plays, TTS stops immediately (both modes). In Placement mode, if the user hedges ("umm", "basically", "I think", long pause > threshold) the examiner may interrupt.
- VAD endpointing: Placement ~250 ms, Viva ~600 ms.
- **AC:** p50 end-of-speech → first audio byte < 1.2 s on a decent connection; TTS cut-off on barge-in < 150 ms.

### F4. Three-panel examiner screen
- **Checklist (left):** rubric checkpoints as an animated to-do. A checkpoint ticks off once half its keywords are hit, and the checkpoint the examiner is probing is marked.
- **Conversation (center):** the only auto-scrolling area. It follows the newest line until the user scrolls up. Lines reveal word by word, canonical terms are highlighted inline, and lines that scroll off the top break into particles.
- **Insights (right):** rubric keyword chips (not yet said, just said, verified, or flagged as misused), then a "Highlights & notes" feed.
- **English bridge card:** when `english_bridge` is non-empty (vernacular explanation detected), the conversation shows a "Say it like this" card with the canonical English phrasing, and the examiner prompts the user to re-say it.
- **Voice dock (bottom):** tick dial and mic button, end, timer. A glowing screen edge shows when the examiner or the student is speaking.
- Visual system: `DESIGN.md` (soft glass and bento cards; lavender→pink in Viva, deep indigo night glass with hot-pink accent in Placement). The earlier black/yellow/cyan/coral palette is retired.

### F5. Voice dock (bottom)
- Tick dial around the mic button, reacting to mic level (user) and examiner output level, with distinct states: idle, listening, thinking, speaking, interrupted.
- Mic button (start/stop session), end-session button, session timer.

### F6. Scorecard
- On session end: keyword hit rate (weighted), checkpoints covered, filler-word count (um, uh, matlab, basically, like, actually, na, yaani…), hesitation pauses (> 1.5 s gaps mid-answer), bridge-cards triggered, missed keywords list.
- CTA: **Start Flash-Grill** (re-drills missed terms). For free users in Viva, also a soft "Try Placement Grill" upsell.

### F7. Flash-Grill
- 3-minute countdown. Rapid-fire prompts built only from missed/flagged keywords ("Define X in one line." / "Use X in a sentence about your project").
- Each keyword hit → chip turns verified; progress dial; ends with mini-scorecard.

### F8. Freemium gating
- Plan flag `free|pro` (localStorage in v1, server-checked later).
- Free: Viva mode, 3 sessions/day, basic scorecard. Pro: Placement mode, unlimited, Flash-Grill on both, history.

### F9. Multilingual speech
- **Listens in code-mixed speech:** Saaras runs with language auto-detect, so students can answer in English, Hinglish, Kanglish, Tanglish and similar mixes, with no language setting needed.
- **Replies in the student's language:** the examiner coaches and explains in the detected language, or in one picked in the TopBar (default "Mirror my language"). Speech languages: English plus 10 Indian languages (Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia), in native script.
- **English where it matters:** canonical technical terms, the probing question (a full English sentence) and the English bridge stay English in every language.
- **AC:** with "Mirror my language", a Hindi answer gets a Hindi reply in Hindi script followed by an English question. The language picker is locked during a session and applies from the next one.

## 5. Risks
- Latency stack-up (ASR final + LLM TTFT + TTS first chunk) → mitigate with streaming everywhere, prefix caching, short outputs, clause-level TTS flushing.
- Code-switched ASR errors on technical terms → alias lists + fuzzy matching + LLM confirmation.
- Browser mic/audio quirks (Safari autoplay) → user-gesture start, AudioWorklet.

## 6. Milestones
1. Docs + API reference + design direction
2. Server relay (Sarvam STT / LLM / TTS) + rubric ingest
3. UI shell (switcher, three panels, dock) on chosen design
4. Session engine wiring, barge-in, scorecard, Flash-Grill
5. Latency pass + polish
