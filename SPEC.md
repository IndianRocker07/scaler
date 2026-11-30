# SPEC — Viva → Placement Defense Simulator

Technical spec. The build follows this document. Vendor API specifics live in [docs/API_REFERENCE.md](docs/API_REFERENCE.md); if they conflict with this file, API_REFERENCE wins for wire details.

## 1. Architecture

```
Browser (Next.js, :3000)                      Relay server (Node, :8787)
┌──────────────────────────┐   WS /session   ┌──────────────────────────────┐
│ Mic → AudioWorklet 16k   │ ──PCM16 bin───▶ │ SessionController            │
│ VAD (client, barge-in)   │ ──JSON ctrl───▶ │  ├─ SarvamSTT (WS, Saaras)   │──▶ Sarvam
│ Checklist/Conv/Insights  │ ◀──JSON evts─── │  ├─ TurnEngine → SarvamLLM   │──▶ Sarvam
│ Player (gapless PCM)     │ ◀──TTS bin───── │  │    └─ HeaderParser        │
│ Scorecard / Flash-Grill  │                 │  └─ SarvamTTS (WS, Bulbul)   │──▶ Sarvam
└──────────────────────────┘   HTTP /api/*   │ RubricService (PDF→text→LLM) │
                              ─────────────▶ └──────────────────────────────┘
```
- All API keys stay on the relay (`SARVAM_API_KEY`, the only vendor key). Browser never talks to vendors directly.
- One WS per session. Binary frames = audio; text frames = JSON events.

## 2. Repo layout
```
/shared/            protocol.ts, rubric.ts, languages.ts   (types only, imported by both)
/server/            Node relay (tsx in dev)
  index.ts          http + ws bootstrap, routes
  config.ts         env, mode configs
  sarvamStt.ts      streaming ASR client
  sarvamTts.ts      streaming TTS client (TtsSocket, per-language TtsPool)
  llm.ts            Sarvam Token Factory (DeepSeek) chat client (fetch + SSE parser)
  headerParser.ts   streaming JSON-header splitter
  prompts.ts        system prompts (rubric pinned first)
  turnEngine.ts     one user turn → header + speech → TTS
  session.ts        SessionController (state machine, barge-in, cancel)
  rubric.ts         ingest → deterministic rubric, content-hash cache
  demoRubrics.ts    built-in viva + placement demo rubrics
/src/               Next.js App Router frontend
  app/page.tsx, app/layout.tsx, app/globals.css, app/page.module.css
  components/       TopBar, ModeSwitcher, LanguagePicker,
                    ChecklistPanel, ConversationPanel (+ conversation/: RevealText,
                    reveal.ts, dust.ts, rows.ts, useFollowScroll.ts), InsightsPanel,
                    KeywordChip, VoiceControl, SiriGlow, UploadPanel, Scorecard,
                    FlashGrill, UpgradeSheet, ErrorToast, Button
  components/ui/    Icon, RevealText, TickDial, CountUp, useNow
  lib/audio/        mic.ts, player.ts, vad.ts (worklet: public/pcm-worklet.js)
  lib/ws.ts         typed session socket
  lib/api.ts        HTTP helpers (rubric upload, demo rubric)
  lib/session.ts    client session controller (server events to store, audio)
  lib/store.ts      zustand session store
  lib/keywords.ts   alias/fuzzy matcher
  lib/checklist.ts  checkpoint status and examiner-probe inference
  lib/metrics.ts    fillers, pauses, hit-rate, checkpoint coverage
```
`npm run dev` runs Next + relay concurrently.

## 3. Mode configs (`server/config.ts`, mirrored in `shared`)
| Field | viva | placement |
|---|---|---|
| plan | free | pro |
| vadEndpointMs | 600 | 250 |
| hedgeInterrupt | false | true |
| hesitationMs (pause counted) | 1500 | 1200 |
| persona | firm, fair lab examiner | adversarial senior interviewer |
| ttsSpeaker / pace | calm, 1.0 | brisk, 1.1 |

## 4. WebSocket protocol (`shared/protocol.ts`)
Client → server (JSON):
```ts
{ type: "start", mode: "viva"|"placement", rubricId: string, language?: string, replyLang?: "auto"|SpeechLang }
// language: STT hint ("auto" default). replyLang: examiner's reply language; "auto" mirrors the student (§6b).
{ type: "barge_in" }                 // client VAD saw user speech during playback
{ type: "flash_grill", keywords: string[] } // start re-drill loop
{ type: "end" }
```
Client → server (binary): PCM16 LE, 16 kHz, mono, ~100 ms chunks.

Server → client (JSON):
```ts
{ type: "ready", sessionId }
{ type: "stt_partial", text }
{ type: "stt_final", text, startMs, endMs, language? }   // language: STT-detected code for this utterance, e.g. "hi-IN"
{ type: "vad", event: "speech_start" | "speech_end" }
{ type: "turn_start", turnId }
{ type: "ui_state", turnId, hit_keywords: string[], flagged_keywords: string[], english_bridge: string }
{ type: "examiner_delta", turnId, text }
{ type: "tts_start", turnId, sampleRate, lang? }   // lang: TTS language_code this turn is voiced in, e.g. "kn-IN"
{ type: "tts_end", turnId }
{ type: "turn_cancel", turnId, reason: "barge_in" | "error" }
{ type: "metrics", ttftMs, firstAudioMs }       // per turn, for latency (dev)
{ type: "error", message }
```
Server → client (binary): TTS audio for the *current* turn (PCM16 mono at `sampleRate` from `tts_start`). Client drops audio after a `turn_cancel` until next `tts_start`.

HTTP:
- `POST /api/rubric` multipart `file` or JSON `{text, mode}` → `Rubric` (cached by sha256(mode+text)).
- `GET /api/rubric/demo?mode=viva|placement` → demo `Rubric`.
- `GET /health`.

## 5. Rubric (`shared/rubric.ts`)
```ts
interface Keyword { id: string; canonical: string; aliases: string[]; weight: 1|2|3 }
interface Checkpoint { id: string; concept: string; keywordIds: string[] }
interface Probe { id: string; checkpointId: string; question: string; adversarial: boolean }
interface Rubric { id: string; mode: Mode; title: string; keywords: Keyword[]; checkpoints: Checkpoint[]; probes: Probe[] }
```
Determinism: temperature 0, JSON output mode, then normalize (lowercase canonical, trim, dedupe, sort keywords by id, stable ids `k1..kn`), `JSON.stringify` with sorted keys. `id` = first 12 hex of the content hash.

PDF → text: `pdf-parse` (or `unpdf`). Truncate to ~24k chars with a notice (never silently).

## 6. LLM turn protocol
System prompt order (stable prefix first → prefix/KV cache friendly):
1. `RUBRIC_JSON` (canonical serialization — byte-stable for the session)
2. Persona + rules for the mode (static string per mode)
3. Output contract (static)
Then messages: rolling history (last ~8 turns) + current user transcript.

Output contract (must be exact):
```
{"hit_keywords":[...canonical...],"flagged_keywords":[...],"english_bridge":"..."}
<examiner speech: max 2 short clauses, ≤ 25 words, English, no markdown>
```
- `english_bridge` = a one-line canonical English rephrase of what the student meant **only** if they used vernacular / non-canonical phrasing; else `""`.
- Params: model from `SARVAM_LLM_MODEL` (default `deepseekv4.1-flash-1017-interactive`, DeepSeek V4.1 Flash via Sarvam Token Factory), `reasoning_effort: "none"` (thinking off), `max_tokens: 100`, `stream: true`, temperature ~0.4.
- `HeaderParser`: accumulates deltas, tracks brace depth/strings, emits `header` object when the first top-level `}` closes; everything after → speech stream. If parse fails → empty header, treat full text as speech.
- Speech deltas are chunked at clause boundaries (`, . ? ! ;` or 8+ words) and pushed to TTS with flush per clause.

## 6b. Multilingual flow
- **Listen:** STT runs with `language_code=auto` (§8b). Each `stt_final` carries the detected `language`. `server/session.ts` tracks the student's language stickily: the first detection needs 2+ words or high confidence; switching away from it needs one confident (≥0.85) utterance of 4+ words, or the same new language on two consecutive utterances.
- **Reply language:** `start.replyLang` is stored once at session start (`"auto"` default). Each turn resolves `replyLang()`: the explicit choice, else the student's detected language, else `en-IN`. The client locks the language picker while a session is running.
- **Per-turn tag:** every live and flash turn is wrapped by `studentTurn(text, replyLang, extra)` in `server/prompts.ts`, which starts with `[reply_lang=xx-IN]`, then `STUDENT: <transcript>` and any `[APP NOTE: ...]`. Only the tag and APP NOTEs are instructions. For `en-IN` the examiner speaks English only. For any other code, it gives a short reaction or hint in that language's native script, then the question as a full English sentence.
- **Always English:** canonical technical terms, the probing question and the `english_bridge` header field.
- **TTS:** the Bulbul `config.language_code` is the turn's language, and `tts_start.lang` reports it. `TtsPool` (`server/sarvamTts.ts`) keeps one pre-warmed socket for the current language. `prewarm(lang)` runs when detection switches language (auto mode only). `acquire(lang)` hands out a socket for the turn and warms the next. Bulbul config is sent once per socket, so a language change opens a fresh socket.

## 7. Session state machine (`server/session.ts`)
`idle → listening → thinking → speaking → listening …` ; any state → `ended`.
- `stt_final` while `listening` → start turn.
- User speech (`vad speech_start` from Sarvam, or client `barge_in`) during `thinking|speaking` → abort LLM stream (AbortController), close/flush TTS, emit `turn_cancel`, go `listening`. The interrupted user speech becomes the next turn.
- Placement hedge interrupt: if a partial transcript accumulates ≥2 filler tokens or a pause > `hesitationMs` mid-answer with < 6 content words, server proactively starts an interrupt turn (LLM prompt flag `interrupt: true` → "Cut in sharply").
- Opening turn: on `start`, examiner asks the first probe (no user input).
- Wrap-up: `trackCoverage` records covered keywords from each turn's `hit_keywords` (matched by canonical term or alias). Once every checkpoint has at least one covered keyword, the next student turn gets `WRAP_UP_INSTRUCTION` once: a one-line verdict on the weakest term, then one final challenge. Not used in Flash-Grill.
- Flash-Grill: separate prompt; each turn = one keyword prompt; client runs the 3-min timer and sends `end`.

## 8. Frontend
- **Layout**: TopBar (logo, ModeSwitcher, plan badge, live status, LanguagePicker) above three panels: Checklist (left, checkpoint progress), Conversation (center, the only auto-scrolling area, word-by-word reveal, particles as lines scroll off), Insights (right, keyword chips plus a highlights and notes feed). Bottom VoiceControl dock (tick dial with mic button, end, timer). The center cell swaps views by phase: UploadPanel, ConversationPanel, Scorecard, FlashGrill. Below 960px the side panels become drawers. Full contract: `DESIGN.md` §2.
- **Audio in**: `getUserMedia` (echoCancellation, noiseSuppression) → AudioWorklet downsampling to 16 kHz PCM16 → 100 ms frames → WS.
- **Audio out**: `player.ts` schedules PCM chunks on an AudioContext with a running `nextStartTime`; `stop()` cancels all sources instantly. Output level (`ttsLevel`) drives the mic dial and the Siri glow.
- **Client VAD** (`vad.ts`): energy VAD with an adaptive noise floor and hangover, used for barge-in while playing and for hesitation metrics. Turn endpointing is server-side (Saaras `silence_duration_ms` per mode config). `@ricky0123/vad-web` was not adopted.
- **Keyword matching** (`keywords.ts`): normalize (lowercase, strip punctuation), match canonical + aliases as token sequences on partial transcripts; fuzzy (Levenshtein ≤1 per token for tokens ≥5 chars). Hit timestamp = arrival of partial → instant highlight. LLM `hit_keywords` confirm/add.
- **Keyword chips** (`KeywordChip`): on a hit, a sweep fills behind the label (scaleX, ~0.5 s) and the chip springs. `verified` adds a check mark; `flagged` adds "!" and uses the `--flag` tone. Hovering shows alias tips. Colours are the DESIGN.md tokens (`--hit`, `--flag`, `--bridge`).
- **Metrics** (`metrics.ts`): fillers list (en + hi/kn/ta/te common: um, uh, like, basically, actually, so, matlab, yaani, ennu, adhu, na, haan, toh), pause detection from VAD gaps, weighted hit rate, checkpoint coverage.
- **Store** (zustand): mode, plan, replyLang and detectedLang, rubric, phase and voice state, transcript segments, keyword states, bridge cards, notes, examiner line, metrics, latency.

## 8b. Vendor wiring (resolved from docs/API_REFERENCE.md)
- **STT**: raw `ws` to `wss://api.sarvam.ai/speech-to-text-realtime/ws` with header `API-SUBSCRIPTION-KEY`.
  - Query: `model=saaras:v4&language_code=auto&stream_type=fast&mode=codemix&endpointing=vad&encoding=linear16&sample_rate=16000&silence_duration_ms=<mode vadEndpointMs>&keyterms=<JSON array of rubric canonical keywords, ≤50>`.
  - Send `{"event":"audio_input","audio":"<b64 PCM16>"}` per ~100 ms chunk, `{"event":"ping"}` every 30 s idle, and `{"event":"end"}` on close.
  - Handle `transcript.partial`, `transcript.final`, `vad.speech_start`, `vad.speech_end`, `error` (`is_fatal`). The detected language on `transcript.final` becomes `stt_final.language`.
  - The relay forwards the client's binary frames after base64-encoding them. One STT socket per session.
- **TTS**: raw `ws` to `wss://api.sarvam.ai/text-to-speech/ws?model=bulbul:v4-flash&send_completion_event=true` with header `Api-Subscription-Key`.
  - First message `{"type":"config","data":{language_code:<turn language, en-IN by default>, speaker, pace, speech_sample_rate:24000, output_audio_codec:"linear16", min_buffer_size:30, max_chunk_length:150}}`. Languages and pooling: §6b.
  - Then `{"type":"text","data":{"text":clause}}` plus `{"type":"flush"}` per clause.
  - Audio arrives as `{"type":"audio","data":{"audio":b64}}`. Strip a 44-byte `RIFF` header if one is present, then forward as a binary frame. `tts_start.sampleRate = 24000`.
  - **Barge-in**: there's no cancel message, so close the socket and keep a **pre-warmed TTS socket** for the current language ready for the next turn (`TtsPool`, §6b).
  - Speakers come from `SARVAM_TTS_SPEAKER_VIVA` / `SARVAM_TTS_SPEAKER_PLACEMENT` env, falling back to `bulbul:v3` speakers if v4 names fail (`BULBUL_MODEL` env).
- **LLM**: DeepSeek V4.1 Flash via Sarvam Token Factory, `POST https://api.sarvam.ai/v2/chat/completions` (`SARVAM_LLM_BASE_URL`), using native `fetch`. There's no SDK. Details: [API_REFERENCE §3b](docs/API_REFERENCE.md).
  - Headers: `api-subscription-key: <key>` and `Authorization: Bearer <key>` (the docs show both). Key: `SARVAM_TOKEN_FACTORY_KEY` if set, else `SARVAM_API_KEY`.
  - Body: `{model, messages, stream:true, max_tokens:100, temperature:0.4, reasoning_effort:"none"}`; `response_format:{type:"json_object"}` for rubric JSON mode.
  - Model: live turns `deepseekv4.1-flash-1017-interactive`; rubric `deepseekv4.1-flash-1017`.
  - The SSE parser reads `choices[0].delta.content` (speech) and `[DONE]`. It ignores `delta.reasoning_content` (thinking) and `:` comment lines and unknown events. The parser also accepts `choices[0].message.content`.
  - Pass an `AbortSignal` for barge-in.
  - Rubric generation: non-streamed, `response_format:{type:"json_object"}`, with "json" and an example in the prompt. On parse failure, extract the first `{...}` block and retry once.

## 9. Design
Visual system is the soft glass / bento system in `DESIGN.md`, which is the UI contract: frosted-glass cards on a lavender→pink mesh, neumorphic controls, dot-matrix numerals and spring motion. Viva is light glass; Placement (`html[data-mode="placement"]`) is deep indigo night glass with a hot-pink accent. The Y2K Desktop / pixel style and the earlier black-yellow-cyan-coral palette are retired.

## 10. Env
```
SARVAM_API_KEY=
SARVAM_TOKEN_FACTORY_KEY=            # optional; blank = SARVAM_API_KEY
SARVAM_LLM_BASE_URL=https://api.sarvam.ai/v2
SARVAM_LLM_MODEL=deepseekv4.1-flash-1017-interactive
SARVAM_RUBRIC_MODEL=deepseekv4.1-flash-1017
BULBUL_MODEL=bulbul:v4-flash
SARVAM_TTS_SPEAKER_VIVA=
SARVAM_TTS_SPEAKER_PLACEMENT=
RELAY_PORT=8787
NEXT_PUBLIC_RELAY_URL=ws://localhost:8787
```
`.env.example` committed; `.env` git-ignored.

## 11. Parallel build plan (subagents)
| Track | Owner model | Files |
|---|---|---|
| A. Shared types + server relay (STT/TTS/LLM/session/rubric) | Sonnet | `/shared`, `/server` |
| B. Audio libs (mic worklet, player, VAD) + ws client + store + keywords/metrics | Sonnet | `/src/lib`, `/public/pcm-worklet.js` |
| C. UI components per DESIGN.md | Sonnet | `/src/components`, `/src/app` |
| D. Demo rubrics, prompts copy, filler lists, README | Haiku | `server/demoRubrics.ts`, `server/prompts.ts`, `README.md` |
Integration + typecheck + smoke test by the lead after tracks land. Contracts = §4 and §5 (build `/shared` first).

## 12. Acceptance checks
- `npm run typecheck` and `npm run build` pass.
- Relay `/health` ok; demo rubric endpoint returns valid rubric.
- With keys set: speak → partial transcript appears, chips highlight, examiner audio plays; speaking over examiner cuts audio.
- Scorecard renders after End; Flash-Grill runs 3 min and ends with mini-score.
- Multilingual: with `replyLang=auto`, answer in Hindi → `stt_final.language` is `hi-IN`, the reply is in Hindi script followed by an English question, and `tts_start.lang` is `hi-IN`.
