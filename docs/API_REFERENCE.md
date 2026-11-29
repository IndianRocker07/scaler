# API Integration Reference (Sarvam AI + DeepSeek)

Verified 2026-11-29 against live docs via fetch. Anything not confirmed is marked **UNVERIFIED**.

> **Decision (2026-11-29):** the app uses **Sarvam only**: Saaras STT, **DeepSeek V4.1 Flash served by Sarvam Token Factory** for the LLM (`deepseekv4.1-flash-1017-interactive` for live turns, `deepseekv4.1-flash-1017` for rubric generation), and Bulbul TTS. One `SARVAM_API_KEY` covers all three (an optional `SARVAM_TOKEN_FACTORY_KEY` can override the LLM key). See section 3b. Section 4 (direct DeepSeek API) is kept for reference only and is not used.
Doc pages were summarized by a fetch tool, so re-check exact field names against the source before shipping.

---
## 1. Sarvam streaming STT

Models: `saaras:v4` (current, default), `saaras:v3` / `saaras:v3-realtime` (legacy).
**Saarika v2.5 is deprecated** ("Do not use it"); replacement is `saaras:v4` + `mode=transcribe`. Saarika has no streaming. (https://docs.sarvam.ai/api-reference-docs/getting-started/models/saarika)

There are TWO streaming endpoints. **Use the Realtime one for a voice agent** (real partials, ms VAD tuning, browser auth documented).

### 1a. Realtime endpoint (recommended)
Sources: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws.md , https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming.md

- URL: `wss://api.sarvam.ai/speech-to-text-realtime/ws`
- Auth: header `API-SUBSCRIPTION-KEY: <key>`; **browser: WebSocket subprotocol `api-subscription-key.<key>`** (server echoes it back). Query-param key: not documented for this endpoint (UNVERIFIED).
- Browser direct? Subprotocol auth is documented, so yes technically. But that puts the key in client code, so use a server relay or short-lived token for production (no token-minting API found: UNVERIFIED).
- Query params (note underscores here):

| param | default | values |
|---|---|---|
| `language_code` | required | `auto` (auto-detect) or `en-IN, hi-IN, bn-IN, kn-IN, ml-IN, mr-IN, or-IN, pa-IN, ta-IN, te-IN, gu-IN, as-IN, ur-IN, ne-IN, kok-IN, ks-IN, sd-IN, sa-IN, sat-IN, mni-IN, brx-IN, mai-IN, doi-IN` (Odia is `or-IN` here, `od-IN` on legacy) |
| `model` | `saaras:v4` | `saaras:v4`, `saaras:v3-realtime` |
| `stream_type` | `balanced` | `fast` (low-latency partials), `balanced`, `simulated` (no partials) |
| `mode` | `transcribe` | `transcribe, translate (-> English), verbatim, translit, codemix`; applies to FINAL only |
| `endpointing` | `vad` | `vad` or `manual` |
| `encoding` | `linear16` | `linear16, linear32, mulaw, alaw` (mono only) |
| `sample_rate` | `16000` | `8000` or `16000` (else close 4000) |
| `threshold` / `prefix_padding_ms` / `silence_duration_ms` / `min_speech_duration_ms` | 0.3 / 300 / 1000 / 250 | VAD tuning (vad mode) |
| `return_timestamps` | false | adds `start_s`/`end_s` to final |
| `prompt`, `keyterms` | none | keyterms: JSON array, <=50 terms x 64 chars, v4 only |

- Audio: raw PCM (no WAV header), mono, base64 inside JSON. ~100 ms chunks = 3200 bytes at 16k/16-bit. With `stream_type=fast`, frame cap is 16,000 bytes (500 ms), else non-fatal `chunk_too_large`. Send audio or `ping` at least every 60 s (inactivity -> 408 / close 1008).
- Client -> server (JSON, `event` field):
```json
{"event":"audio_input","audio":"<base64 PCM>"}
{"event":"end"}
{"event":"ping"}
{"event":"config.update","language_code":"hi-IN"}
```
  `config.update` field layout is UNVERIFIED (SDK: `RealtimeConfigUpdate(mode=..., prompt=...)`). Manual endpointing only: `{"event":"speech_start"}`, `{"event":"speech_end"}`, `{"event":"flush"}`.
- Server -> client (`event` field): `session.begin` (request_id, config), `vad.speech_start` / `vad.speech_end` (`utterance_idx`, `confidence`), `transcript.partial` (`utterance_idx`, `text`, `language` if auto), `transcript.final` (`utterance_idx`, `text`, plus `language`, `language_confidence` if auto; `start_s`, `end_s` if timestamps), `config.updated`, `pong`, `session.end` (`audio_duration_s` billed), `error` (`code`, `message`, `is_fatal`, `status_code`).
- Errors: `invalid_request`, `invalid_model`, `invalid_subscription_key` (401), `inactivity_timeout` (408) are fatal; `chunk_too_large`, `invalid_config` are non-fatal. Close codes: 1003 key/quota/rate, 1008 inactivity, 1011 server (retry), 4000 bad param / not enabled.
- Latency tips (docs): `stream_type=fast` for agents; barge-in on `vad.speech_start` or early partials, not on final; use `config.update` instead of reconnecting; ~100 ms chunks.
- "Beta access denied" appears among 4000 causes, so account enablement may be needed (UNVERIFIED which accounts).

### 1b. Legacy endpoint (final-only transcripts, no partials)
Source: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/ws.md

- URL: `wss://api.sarvam.ai/speech-to-text/ws`; auth header `Api-Subscription-Key`. Browser auth: **not documented** (UNVERIFIED; use a server relay).
- Query (note HYPHEN in `language-code`): `language-code` (`unknown` = auto, default; or codes above, Odia `od-IN`), `model` (`saaras:v4` default, `saaras:v3`), `mode` (transcribe|translate|verbatim|translit|codemix), `sample_rate` (16000|8000), `input_audio_codec` (`wav|pcm_s16le|pcm_l16|pcm_raw`), `high_vad_sensitivity`, `vad_signals`, `flush_signal` (true/false), VAD tuning (`positive_speech_threshold` 0.7, `negative_speech_threshold` 0.45, `min_speech_frames` 2, `first_turn_min_speech_frames` 8, `negative_frames_count` 18, `negative_frames_window` 24, `pre_speech_pad_frames` 9, ...), `keyterms`.
- Client messages:
```json
{"audio":{"data":"<base64>","sample_rate":"16000","encoding":"audio/wav"}}
{"type":"flush"}
```
  Per-message `sample_rate` is legacy (16000/22050/24000 as strings); prefer the connection-level one. For raw PCM set `input_audio_codec=pcm_s16le`.
- Server messages: envelope `{"type":"data|error|events","data":{...}}`
  - data: `request_id, transcript, language_code, language_probability, metrics{audio_duration, processing_latency}`; `timestamps` and `diarized_transcript` always null.
  - error: `{error, code}`
  - events (needs `vad_signals=true`): `{event_type, timestamp, signal_type: "START_SPEECH"|"END_SPEECH", occured_at}` (the "occured_at" spelling is from the docs).

### 1c. Translate-to-English variant
- Preferred: same endpoints with `mode=translate` on `saaras:v4` (Indic speech -> English text).
- Legacy: `wss://api.sarvam.ai/speech-to-text-translate/ws` (header `Api-Subscription-Key`, **only `saaras:v3`**, same VAD/codec params; optional `{"type":"config","prompt":"..."}` message; transcript is English). Marked legacy, no sunset date. Source: https://docs.sarvam.ai/api-reference/legacy/speech-to-text-translate/translate/ws.md
- Code-mixed: `mode=codemix` (English in Latin script, Indic in native script); auto-detect via `language_code=auto` (realtime) / `unknown` (legacy).

---
## 2. Sarvam Bulbul streaming TTS
Sources: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/streaming-api/web-socket.md , https://docs.sarvam.ai/api-reference/text-to-speech/stream.md

- Latest: **`bulbul:v4-flash`** (200+ persona voices); `bulbul:v3` (37 voices). WS max sample rate 24 kHz.
- URL: `wss://api.sarvam.ai/text-to-speech/ws?model=bulbul:v4-flash[&send_completion_event=true]`. Model is set ONLY via URL (`model` in config is ignored); spec default is v3, so always set it.
- Auth: header `Api-Subscription-Key` or `Authorization: Bearer <key>`; **browser: subprotocol `api-subscription-key.<key>`**; query-param key is REJECTED. Bad key -> HTTP 403 at upgrade; 429 rate limit.
- Client messages:
```json
{"type":"config","data":{"language_code":"hi-IN","speaker":"simran_en_customer","pace":1.0,
  "speech_sample_rate":24000,"output_audio_codec":"linear16","min_buffer_size":30,"max_chunk_length":150}}
{"type":"text","data":{"text":"..."}}
{"type":"flush"}
{"type":"ping"}
```
  Text is 1-2500 chars. `flush` forces synthesis of the buffer (send at end of each utterance). `ping` gets no reply; send within 60 s idle. Config must be first; a new config flushes the buffer first.
- Config fields: `language_code` (required: bn-IN en-IN gu-IN hi-IN kn-IN ml-IN mr-IN od-IN pa-IN ta-IN te-IN), `speaker` (required, lowercase, must match model; always set explicitly), `pace` 0.5-2.0, `pitch` -0.5..0.5, `loudness` 0.1-2.5, `temperature` 0.01-1.0 (default 0.6), `speech_sample_rate` 8000|16000|22050 (default)|24000, `output_audio_codec` mp3 (default)|wav|aac|flac|linear16|mulaw|alaw|opus (opus not at 22050), `output_audio_bitrate` 32k..192k (default 128k), `enable_preprocessing`, `dict_id`, `min_buffer_size` 30-200 (default 50), `max_chunk_length` 50-500 (default 150). Whether v3/v4-flash ignore pitch/loudness: sources conflict (UNVERIFIED).
- v3 speakers: shubh (default), aditya, ritu, priya, neha, rahul, pooja, rohan, simran, kavya, amit, dev, ishita, shreya, ratan, varun, manan, sumit, roopa, kabir, aayan, ashutosh, advait, anand, tanya, tarun, sunny, mani, gokul, vijay, shruti, suhani, mohit, kavitha, rehan, soham, rupali. v4-flash voices are named `<name>_<lang>_<style>`, e.g. `shubh_hi_devotional`, `simran_en_customer`; full list is on the Sarvam Voices page (not fetched: UNVERIFIED which names exist).
- Server messages:
```json
{"type":"audio","data":{"request_id":"..","content_type":"audio/mpeg","audio":"<base64>"}}
{"type":"event","data":{"event_type":"final"}}
{"type":"error","data":{"message":"..","code":422}}
```
  `event` only with `send_completion_event=true`, sent after each flush. For `linear16`, the content_type (docs mention `audio/pcm`) and whether each chunk carries a WAV header: UNVERIFIED, test it.
- Error codes: 422 invalid, 400 unsupported sample rate, 408 idle, 500 bad JSON. Close: 1006/1011 -> reconnect with exponential backoff + jitter and resend config.
- Latency: lower `min_buffer_size` (30), send short text chunks (<500 chars suggested), flush per utterance, reuse the connection, use `linear16` at 24000 to skip mp3 decode. **No cancel message**: for barge-in, stop playback, close the TTS socket, open a new one.
- JS SDK snippet (from docs):
```js
import { SarvamAIClient } from "sarvamai";
const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });
const socket = await client.textToSpeechStreaming.connect({ model: "bulbul:v4-flash", send_completion_event: "true" });
socket.on("message", (m) => {
  if (m.type === "audio") out.write(Buffer.from(m.data.audio, "base64"));
  else if (m.type === "event" && m.data.event_type === "final") { out.end(); socket.close(); }
});
await socket.waitForOpen();
socket.configureConnection({ type: "config", data: { language_code: "hi-IN", speaker: "simran_en_customer", output_audio_codec: "mp3" } });
socket.convert("namaste"); socket.flush();
```

---
## 3. Sarvam chat completions (fallback LLM)
Source: https://docs.sarvam.ai/api-reference/chat/chat-completions.md

- `POST https://api.sarvam.ai/v1/chat/completions`; page says send both `Authorization: Bearer <token>` and `api-subscription-key: <key>` (whether one alone works: UNVERIFIED).
- **Superseded for this app:** the LLM now uses Token Factory DeepSeek (section 3b). This v1 endpoint is kept for reference only.
- Models: `sarvam-105b` (128K ctx), `sarvam-105b-conversations` (32K ctx, reasoning off, meant for voice agents). `sarvam-m` / `sarvam-30b` are not listed on this page.
- OpenAI-style params: `messages, model, temperature, top_p, max_tokens (default 2048), stream, stop, tools, tool_choice, response_format (text|json_object|json_schema), reasoning_effort (none|low|medium|high|max)`; `n` only 1. SSE chunk format is not documented on the page (assume OpenAI-style: UNVERIFIED).
```bash
curl -X POST https://api.sarvam.ai/v1/chat/completions -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
 -d '{"model":"sarvam-105b-conversations","stream":true,"messages":[{"role":"user","content":"Say hi"}]}'
```

---
## 3b. Sarvam Token Factory (DeepSeek) — USED for LLM
Sources:
- https://docs.sarvam.ai/api/token-factory/chat-completions.md (endpoints, auth, streaming, response_format)
- https://docs.sarvam.ai/api-reference/chat/chat-completions-v2.md (V2 request body, reasoning_effort enum per model)
- https://docs.sarvam.ai/api/token-factory/models/deepseek-v4.1-flash-1017.md (model id, tiers, pricing, caching, speed)
- https://docs.sarvam.ai/api/token-factory/models.md (model table)
- https://docs.sarvam.ai/api/token-factory/how-to/adjust-the-models-thinking-level.md (reasoning_effort)
- https://docs.sarvam.ai/api/token-factory/llms.txt (page index)
- https://www.sarvam.ai/blogs/sarvam-token-factory/ (launch claims; vendor-reported)

- **Endpoint:** `POST https://api.sarvam.ai/v2/chat/completions` (OpenAI-style body). The app reads the base from `SARVAM_LLM_BASE_URL` (default `https://api.sarvam.ai/v2`). The v1 endpoint does not serve DeepSeek.
- **Auth:** header `api-subscription-key: <key>`. The page also accepts `Authorization: Bearer <key>`; the app sends both, as before. Examples use `SARVAM_API_KEY`. The page does not state whether a separate Token Factory key exists. The app uses `SARVAM_TOKEN_FACTORY_KEY` if set, else `SARVAM_API_KEY`. Whether a Token Factory-only key works: UNVERIFIED.
- **Model ids (case-sensitive):**
  - `deepseekv4.1-flash-1017`: DeepSeek V4.1 Flash, Standard endpoint ("built for background and batch work"). Used for rubric generation. ₹14 in / ₹0.25 cached / ₹55 out per 1M (introductory through end of 2026). Speed: ~80 tok/s (vendor claim).
  - `deepseekv4.1-flash-1017-interactive`: same model, Interactive endpoint ("about 200 tokens per second per user, built for coding agents"). Used for live turns (latency-sensitive). ₹25 / ₹0.5 / ₹105 per 1M. Speed is a vendor claim.
  - `deepseekv4-pro` (Provisioned Throughput only), `glm5.3`, `glm5.3-flash`, `gemma4`, `kimi-k3.1-pro`, `qwen38-27b`, `sarvam-105b`, `sarvam-105b-conversations` are also on V2. `GET /v2/models` lists served ids (not called here).
  - The model page lists the `-interactive` variant's speed/price; the V2 reference lists it in the `none` allowed set. Whether it is a separate endpoint or a flag on the same endpoint is not stated.
- **Disable thinking:** `reasoning_effort: "none"` (allowed for both `deepseekv4.1-flash-1017` variants). Default when omitted is `high` (thinking on). Alternatives documented on the model page: `thinking: {"type":"disabled"}` and `chat_template_kwargs: {"enable_thinking": false}` (via `extra_body` in SDKs). The app sends `reasoning_effort: "none"` only.
- **Body the app sends:** `{model, messages, stream, max_tokens, temperature, reasoning_effort:"none"}` plus `response_format:{"type":"json_object"}` when jsonMode. Reasoning and the answer share `max_tokens`. With thinking off, reasoning tokens should be 0 (UNVERIFIED on live calls).
- **Streaming (SSE):** `data: {chat.completion.chunk}` lines; answer text in `choices[0].delta.content`; thinking in `choices[0].delta.reasoning_content` (streams first when reasoning is on; the app ignores it). Final chunk may have an empty `choices` when `stream_options.include_usage` is set. Ends with `data: [DONE]`. Live-stream check: UNVERIFIED.
- **JSON mode:** `response_format` `json_object` is listed as supported on the Token Factory chat page. Support for this specific model could not be confirmed (the model page's feature markers did not survive extraction). Rubric JSON parsing has a fallback (extract the first `{...}` block, retry once). Model-level JSON mode: UNVERIFIED.
- **Context and caching:** 1,048,576-token context, shared by prompt, reasoning and output. Prompt caching is automatic. Usage reports `usage.prompt_tokens_details.cached_tokens` (null on a miss). The page vendor-reports 95.7% of DeepSeek V4.1 Flash prompt tokens served from cache. The page does not document how to build a cache prefix; the `x-session-affinity` header (optional, per conversation) may help reuse cache. The app does not send it (no conversation id in `llm.ts`). Caching minimum and TTL: UNVERIFIED.
- **Tool calling / structured output:** tool calling is supported on the model. Structured output not confirmed for this model (see JSON mode).
- **Limits:** `n` must be 1. `max_tokens` cannot exceed the context window. Bodies over 32 MiB return 413. Images are not used by the app.
- **Region:** the Token Factory page says the models are served from GPU clusters in India. Data-retention terms: not found.
- **Unverified in this section:** live-call behavior (thinking off, streaming field names, JSON mode on this model), whether a Token Factory-only key exists, and all speed and TTFT numbers (vendor-reported only).

---
## 4. DeepSeek API
Sources: https://api-docs.deepseek.com/ , /api/list-models , /api/create-chat-completion , /guides/thinking_mode , /guides/kv_cache , /guides/json_mode , /quick_start/pricing

- Base URL (OpenAI-compatible): `https://api.deepseek.com`, `POST /chat/completions`, `Authorization: Bearer $DEEPSEEK_API_KEY`. Anthropic-compatible: `https://api.deepseek.com/anthropic`.
- **Model id for "DeepSeek V4.1 Flash": `deepseek-flash`** (served by DeepSeek-V4.1-Flash-1017; `/models` display name "DeepSeek-V4.1-Flash"). Other id: `deepseek-v4-pro` (DeepSeek-V4-Pro-0813). Legacy `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` still work, route to V4.1 Flash and bill at Flash rate. `GET /models` lists live ids.
- Context 1M, max output 384K; Flash supports vision; concurrency limit 2,500 (flash) / 500 (pro).
- **Thinking is ON by default.** Non-thinking: `{"thinking":{"type":"disabled"}}` (Python OpenAI SDK: `extra_body={"thinking":{"type":"disabled"}}`; Node SDK: extra top-level field, TS may need a cast). `thinking` overrides `reasoning_effort` (none|low|high|max). `temperature` and penalties have no effect in thinking mode; their behavior in non-thinking is not stated on the thinking page (assume honored: UNVERIFIED). `top_p` is fixed at 1.0 on deepseek-flash in non-thinking. `max_tokens` default 8K non-thinking.
- Streaming: `stream:true` returns `text/event-stream`, `data: {chat.completion.chunk}` lines with `choices[0].delta.{role,content,reasoning_content,tool_calls}`, `finish_reason` null until the last chunk, ends with `data: [DONE]`. `stream_options:{"include_usage":true}` adds `usage` to chunks (null except last). Keep-alive comment lines: UNVERIFIED (ignore lines starting with `:` defensively).
```js
import OpenAI from "openai";
const c = new OpenAI({ baseURL: "https://api.deepseek.com", apiKey: process.env.DEEPSEEK_API_KEY });
const s = await c.chat.completions.create({
  model: "deepseek-flash", stream: true, stream_options: { include_usage: true },
  thinking: { type: "disabled" },   // extra field; cast in TS
  messages: [{ role: "system", content: "..." }, { role: "user", content: "..." }],
});
for await (const ch of s) process.stdout.write(ch.choices[0]?.delta?.content ?? "");
```
- JSON mode: `response_format:{"type":"json_object"}`; prompt MUST contain the word "json" plus an example; set `max_tokens` high enough; invalid output can come back as blank content with `finish_reason:"stop"` so retry. Only `text` and `json_object` types are documented (no json_schema).
- Context caching: automatic, on by default, no code changes, disk-based prefix cache. A later request hits if it starts with a stored prefix unit (end of user input, end of model output, common prefixes, fixed token intervals). Put system prompt and static context FIRST, varying content last. Usage fields: `usage.prompt_cache_hit_tokens`, `usage.prompt_cache_miss_tokens` (sum = `prompt_tokens`; also `prompt_tokens_details.cached_tokens`). Best-effort; building takes seconds; cleared after hours to days. Minimum prefix size: not specified (UNVERIFIED).
- Pricing per 1M tokens (USD), off-peak / peak (peak = 01:00-04:00 and 06:00-10:00 UTC Mon-Fri excl. Chinese holidays; off-peak is half):
  - deepseek-flash: cache hit 0.003 / 0.006, miss 0.15 / 0.3, output 0.6 / 1.2
  - deepseek-v4-pro: cache hit 0.022 / 0.044, miss 0.66 / 1.32, output 1.98 / 3.96
- Latency: no official TTFT numbers in docs (UNVERIFIED). Use non-thinking, modest max_tokens, a stable cached prefix, stream, and pipe sentence boundaries to TTS.
- DeepSeek also advertises its own ASR/TTS APIs; not researched, Indic quality UNVERIFIED.

---
## 5. Node/TypeScript SDK

- Official npm package: **`sarvamai`** (registry latest 1.1.23 on 2026-11-29; one dependency `ws ^8.16.0`; Node built-ins `fs/os/path/crypto/stream` mapped to false for browser bundles, so a browser build seems intended, UNVERIFIED). GitHub repo URL: UNVERIFIED (guess `sarvamai/sarvam-ai-js` returned 404; npm page returned 403).
- Client: `new SarvamAIClient({ apiSubscriptionKey })`.
- Realtime STT (docs snippet):
```js
const socket = await client.speechToTextRealtimeStreaming.connect({
  language_code: "hi-IN", stream_type: "fast", "Api-Subscription-Key": KEY,
});
socket.on("open", () => {
  socket.sendRealtimeAudioInput({ event: "audio_input", audio: chunkBase64 });
  socket.sendRealtimeEnd({ event: "end" });
});
socket.on("message", (m) => {
  if (m.event === "transcript.partial") { /* m.text */ }
  if (m.event === "transcript.final") { /* m.text */ }
  if (m.event === "error") { /* m.code, m.message */ }
});
```
- TTS: `client.textToSpeechStreaming.connect({model, send_completion_event})`, `.waitForOpen()`, `.configureConnection({type:"config",data})`, `.convert(text)`, `.flush()`, `.close()` (section 2).
- Legacy STT JS method names (e.g. `speechToTextStreaming.connect`): UNVERIFIED. Python: `speech_to_text_streaming.connect(model, mode, language_code)`.
- DeepSeek: no special SDK; use the `openai` npm package with `baseURL`.

---
## Architecture notes
- Browser direct to Sarvam is possible via subprotocol auth (STT realtime + TTS) but exposes the key; prefer a thin server relay (Node `ws`) adding the header. Legacy STT has no documented browser auth.
- Voice loop: mic PCM16 16k ~100 ms chunks -> STT realtime (`fast`, `language_code=auto`, `mode=codemix` or `transcribe`) -> on `transcript.final` -> Token Factory `deepseekv4.1-flash-1017-interactive` (`reasoning_effort: "none"`) stream -> sentence chunks -> Bulbul WS `linear16` 24k -> flush per sentence/utterance; on `vad.speech_start` during playback, close the TTS socket.
