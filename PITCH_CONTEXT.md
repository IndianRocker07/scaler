# Grill — Presentation Context Pack

> **What this file is:** a complete, plain-English explanation of the product idea, written to be pasted whole into a presentation-building agent. It is deliberately light on engineering detail: it explains *what we are building, for whom, why it matters, and what it looks like in use*. Product name is a working title — "Grill" — and can be renamed.
>
> **One line to remember:** *Grill is a voice-first mock examiner that turns "I know it but I can't explain it" into interview-ready English.*

---

## 1. The pitch, at three lengths

**Six words:** Rehearse the interview before it decides your future.

**One sentence:** Grill is a real-time voice examiner that grills Indian engineering students on their own lab experiments, projects and resumes — and teaches them to say what they know in the canonical English that examiners and recruiters actually score.

**Short paragraph:** Indian engineering students usually understand their code. What they cannot do is explain it under pressure in the exact English their evaluator expects. They mix in Hindi, Kannada, Tamil or Telugu, hedge, and freeze. Grill puts them in front of a pushy, interrupting examiner that knows their syllabus or their resume, listens in whatever language mix they speak, and coaches them toward the precise technical English that earns marks. It starts free with college lab vivas — the moment every student panics — and becomes a paid placement-interview trainer when the stakes get real.

---

## 2. The problem

Picture a second-year student in a DBMS lab viva. She built the project. She can explain every table and every join — but she explains it in Kannada-English: *"idhu primary key, adhu foreign key..."* The external examiner wants "primary key", "referential integrity", "third normal form". She knows the concepts; she does not produce the vocabulary on demand. She loses marks for language, not understanding.

The same student, two years later, sits in a placement interview. The interviewer asks "why Redis?" She says "basically, for speed, like..." and starts bluffing. She has never been pushed, interrupted, or asked a follow-up that exposes the gap.

Three things are broken:

1. **Understanding is not the bottleneck — articulation is.** Scoring rewards canonical technical English, not vernacular comprehension.
2. **Nobody rehearses under realistic pressure.** Mock interviews are expensive, scarce, generic, and almost never built around *your* lab manual or *your* resume.
3. **Feedback arrives too late and too vaguely.** A grade or a rejection tells you that you failed, not which term you missed or which concept you bluffed.

---

## 3. The insight

> Students do not need another course. They need a **sparring partner that knows their material, speaks their language, and scores them on the words that matter.**

Two design consequences follow from that:

- **The material must be theirs.** Generic question banks feel fake. A rubric generated from the student's own lab manual, README, code or resume feels like the real thing.
- **The feedback must be immediate and visible.** Not a report a week later — keywords lighting up the moment they are spoken, checkpoints ticking off, and a clear "you bluffed this one" signal in the moment.

---

## 4. The product: one screen, two modes

Grill is a single, voice-first screen with a toggle at the top, in the spirit of the ChatGPT ↔ Codex switcher. The layout never changes between modes; only the examiner persona, the pressure level and the colour theme do. That seamlessness is deliberate: the free product and the paid product must feel like the same room.

### Mode 1 — Lab Viva (Free: the hook)

- For semester practicals and lab exams.
- Upload the lab manual PDF, the experiment write-up, or the code file.
- A firm but fair lab examiner asks viva-style questions about that exact experiment.
- Goal: build the habit and the trust. Students return every semester, so by placement season they are already inside the product.

### Mode 2 — Placement Grill (Pro: the business)

- For campus placements and internship interviews.
- Upload a resume, a GitHub README, or project code.
- An adversarial senior interviewer probes depth, catches bluffing, and interrupts hedging.
- Tighter timing, sharper follow-ups, a full diagnostic scorecard, and a re-drill loop.

**Why this order matters:** the free tier is not a demo of the paid tier — it is a genuinely useful product that creates a recurring habit at the exact moment students feel the pain. The paid tier arrives when the pain becomes expensive (a job offer).

---

## 5. What a session actually feels like

**Priya, second-year, the night before her DBMS viva.**
She drops in her lab manual. The screen becomes three panels: a checklist of concepts on the left, the conversation in the middle, and live keyword insights on the right. The examiner opens: *"Explain the difference between a primary key and a foreign key."* She answers in Kanglish. The words "primary key" and "foreign key" light up as green chips the instant she says them. When she drifts into vernacular for "referential integrity", a soft card appears: **"Say it like this: a foreign key must reference a unique key in another table."** She re-says it in English, and the checkpoint ticks off. Ten minutes later she has a scorecard: which concepts she covered, which terms she never said, how many times she said "basically".

**Arjun, final-year, three weeks from placements.**
He uploads his resume and a README for his real-time chat app. The room goes dark indigo. The examiner is brisk: *"Why WebSockets over long polling?"* He starts a long hedge — *"so basically, I think, like..."* — and gets cut off mid-sentence. *"No padding. Why?"* He tightens up. He is pushed on delivery guarantees, on what happens when a node dies mid-broadcast, on whether his app really preserves message ordering. At the end: a scorecard naming exactly which terms he bluffed, plus a three-minute **Flash-Grill** that rapid-fires only the ones he missed until each chip turns verified.

That loop — *speak, get caught, get corrected, say it again* — is the product.

---

## 6. The core loop, in plain English

1. **Bring your material.** Upload a PDF, a code file, a README, a resume, or just paste text. No upload works too: demo rubrics ship built in.
2. **It builds a rubric.** The document becomes a deterministic study plan: canonical technical keywords, conceptual checkpoints, and a set of probing follow-up questions — some deliberately adversarial.
3. **You talk. It listens.** Your voice streams in. The examiner hears English, Hinglish, Kanglish, Tanglish and other mixes without you choosing a setting.
4. **The UI reacts while you speak.** Keywords turn into chips and light up as you say them. Checkpoints tick off. Canonical terms are highlighted inline. A "Say it like this" card appears when you explain something well but in the wrong register.
5. **It pushes back.** If you start speaking, the examiner stops instantly. In Placement mode, hedging and long pauses get you interrupted on purpose.
6. **You get a scorecard.** Weighted keyword hit rate, checkpoint coverage, filler-word count, hesitation pauses, bridge cards triggered, and the exact terms you missed.
7. **You drill the gaps.** Flash-Grill is a three-minute rapid-fire round built only from what you missed, ending in a mini-score.

---

## 7. What makes it different

| Most interview prep | Grill |
|---|---|
| Generic question banks | Questions generated from **your** lab manual, code or resume |
| Text chat or recorded video | **Live duplex voice** with interruption, like a real examiner |
| English-only, or English-as-a-second-step | **Listens to code-mixed speech** and replies in your language, while keeping technical terms in English |
| Feedback after the fact | **Feedback in the moment** — terms light up as you speak |
| "Practice more" | **A specific, measured gap list** and a drill that targets it |
| One product for everyone | **A free habit-forming viva tool** that graduates into a paid placement trainer |

The defensible idea is not any single feature. It is the combination of *your material → a scored rubric → a voice examiner that interrupts → in-the-moment vocabulary coaching → a re-drill of exactly your gaps*.

---

## 8. Language: the part everyone else gets wrong

- **Listens in any mix.** Students answer naturally. No "please select your language" friction, no penalty for code-switching mid-sentence.
- **Replies in the student's language.** By default the examiner mirrors the language it hears — English plus ten Indian languages, in native script — or the student can pick one. It locks during a session so the experience stays coherent.
- **Stays English where it counts.** The canonical technical term, the probing question, and the "say it like this" bridge are always in English. That is the whole point: warm, familiar coaching wrapped around the exact vocabulary that gets scored.

This is the nuance most competitors miss. Fully translating the experience would remove the very thing being trained. Grill deliberately keeps one foot in each language.

---

## 9. Look and feel

One screen, no page scroll, built like a calm premium instrument rather than a study app.

- **Flat bento layout.** Three cards: Checklist, Conversation, Insights — plus a slim top bar and a voice dock at the bottom.
- **Word-by-word lyric reveal.** New lines arrive like Apple Music lyrics; old lines soften and drift away as particles.
- **A dial, not a progress bar.** A semicircular tick dial around the mic reacts to your voice and the examiner's, and shows idle, listening, thinking, speaking and interrupted states.
- **Two moods, one layout.** Viva is light and airy on a soft off-white canvas. Placement flips the same tokens to deep near-black with a hot-pink accent.
- **Motion with intent.** Springs on every press, a glowing screen edge while someone is speaking, and a hard respect for reduced-motion settings.
- **Mobile-aware.** Below 960px the side panels become drawers, so the conversation stays the hero.

Design principle: **the interface should feel like a room you want to walk into the night before an exam** — not a dashboard, not a chatbot.

---

## 10. Under the hood, without the jargon

Grill is a browser app plus a thin relay server. The relay keeps the speech and language keys private and orchestrates three jobs:

- **Hearing** — streaming speech-to-text tuned for Indian languages and code-mixed speech.
- **Thinking** — a fast, low-latency language model that returns two things per turn: a tiny machine-readable summary (which keywords were hit, which were misused, whether an English rephrase is needed) and one or two short spoken lines.
- **Speaking** — streaming text-to-speech that starts playing almost immediately, in the student's language.

Three design choices make it feel live:

- **The UI state arrives before the audio.** Keywords and checklist update while the examiner is still drawing breath, so feedback feels instant.
- **Everything streams.** No waiting for a full paragraph before audio starts, no waiting for a full transcript before responding.
- **Interruption is first-class.** Stop the examiner instantly; the next thing you say becomes the next turn.

Everything runs on **Sarvam's stack** — Saaras for speech-to-text, DeepSeek V4.1 Flash served through Sarvam Token Factory for the examiner's brain, Bulbul for voice — behind a single API key held on the server. The browser never talks to a vendor directly.

**Target feel:** under ~1.2 seconds from the end of your sentence to the examiner's first word, and under 150 ms to cut the examiner off. Fast enough that you stop noticing the machine.

---

## 11. Who it is for

**Primary:** Indian engineering undergraduates, second year through final year, preparing for lab vivas and campus placements. They are comfortable in code, uncomfortable in interview English, and already live on their phones and laptops.

**Secondary:** tier-2 and tier-3 college training-and-placement cells that need affordable, repeatable mock-interview practice at scale; and student clubs and bootcamps running placement prep.

**Beachhead:** one campus, one semester, one subject. Practicals are seasonal and social — students tell each other what worked the night before a viva.

---

## 12. Why now

- **Indic voice AI finally works.** Streaming speech recognition that handles code-mixed Indian speech, and natural Indian-language text-to-speech, are now good enough and cheap enough to build a real-time examiner.
- **Fast models are fast enough.** Low-latency, low-cost inference makes a sub-second conversational loop economically viable at student prices.
- **The pain is universal and recurring.** Every engineering student has vivas every semester and placements every year; the anxiety is predictable and seasonal.
- **The category is under-served.** Global interview-prep tools are English-first and resume-generic. Nobody owns "explain your own project, out loud, under pressure, in the language you actually think in".

*(Speaker note: if the deck needs market sizing, add verified numbers for Indian engineering enrolment and campus hiring — they are not stated in the product docs and should not be invented on a slide.)*

---

## 13. Business model

**Freemium with a sharp, honest split.**

| | Free (Viva) | Pro (Placement) |
|---|---|---|
| Mode | Lab Viva | Placement Grill |
| Sessions | ~3 per day | Unlimited |
| Inputs | Lab manual / code / notes | Resume, README, project code |
| Pressure | Firm but fair, forgiving timing | Adversarial, tight timing, hedge interruption |
| Scorecard | Basic | Full diagnostic + history |
| Flash-Grill re-drill | — | Included |

The free tier is the acquisition engine: it is useful enough to earn a weekly habit during term, which means the student is already trained on the product when placement season starts. The conversion moment is natural, not coercive — *"now let's do the version that decides your offer."*

No payments or accounts in the first version; the plan flag is local. That is intentional: prove the loop before building the billing.

---

## 14. How we will know it works

- **Habit:** at least three viva sessions per active user per semester.
- **Conversion:** Viva → Placement trial → paid.
- **Speed:** median end-of-speech to first examiner audio under ~1.2 seconds.
- **Improvement:** keyword hit rate rising session over session for the same student.
- **Retention:** weekly active students during practical season.

The north star is not sessions started. It is **terms that stop being missed**.

---

## 15. Risks, and how the design answers them

| Risk | Answer |
|---|---|
| Latency stacks up and the conversation feels laggy | Streaming at every stage, tiny model outputs, stable prompt prefix for caching, clause-level speech synthesis |
| Code-mixed speech mangles technical terms | Alias lists, fuzzy matching, and the model confirming hits — plus keyterm hints fed to the recogniser |
| Students game it or feel judged | The tone is coaching, not punishment; the bridge card reframes vernacular as "almost there", never "wrong" |
| Free users never convert | The two modes share one layout and one habit; the upgrade is a mode switch, not a new product |
| Browser audio quirks | Explicit user gesture to start, worklet-based capture, instant audio teardown on interruption |

---

## 16. Where the build stands

The core experience is built and runnable:

- Three-panel examiner screen with mode switcher, checklist, conversation, insights, voice dock and glow.
- Streaming speech-to-text, examiner turns, streaming speech-out, and barge-in.
- Rubric generation from uploads, deterministic and cached, plus built-in demo rubrics for both modes.
- Keyword chips, inline highlighting, English bridge cards, checkpoints.
- Scorecard and a three-minute Flash-Grill.
- Multilingual listening and reply, with English preserved for technical terms.
- Docker and hosted deployment paths for the app and the relay.

**What is intentionally not built yet:** real accounts, payments, session history on a server, native mobile apps, and anything beyond the languages the speech vendor supports.

---

## 17. Roadmap, in product language

1. **Prove the viva habit.** One campus, one subject, measure repeat usage and keyword improvement.
2. **Open Placement Grill.** Resume-aware adversarial interviews, history, and a paid plan.
3. **Make progress visible.** Session-over-session trend lines, a personal "terms I keep missing" list, shareable progress.
4. **Go to institutions.** A placement-cell dashboard: cohort readiness, common gaps, bulk practice.
5. **Widen the arena.** Group discussions, HR rounds, system-design rounds — same engine, new personas.

---

## 18. Suggested deck outline (12 slides)

1. **Title** — Grill: rehearse the interview before it decides your future.
2. **The moment** — a student who knows the answer but cannot say it in the scored English.
3. **The problem** — articulation, not understanding; no realistic rehearsal; vague feedback.
4. **The insight** — a sparring partner that knows *your* material and speaks *your* language.
5. **The product** — one screen, two modes: free Lab Viva, paid Placement Grill.
6. **Live demo / walkthrough** — Priya's viva, then Arjun's grill.
7. **The loop** — upload → rubric → voice grilling → live insights → scorecard → re-drill.
8. **Why it is different** — the comparison table from §7.
9. **Language as a feature** — listen in any mix, reply in their language, score in English.
10. **Design** — one calm screen, two moods, feedback that arrives while you speak.
11. **Business** — free habit, paid stakes; conversion and success metrics.
12. **Ask / next** — campus pilot, then placement season.

---

## 19. Tone and vocabulary notes for the deck

- Say **"examiner"** and **"grill"**, not "AI chatbot" or "LLM interviewer". The product is a room, not a model.
- Say **"canonical English"** or **"the words that get scored"**, not "formal English". It is about vocabulary, not accent or fluency.
- Say **"code-mixed speech"** or name the mixes — Hinglish, Kanglish, Tanglish. Avoid "vernacular" without an example.
- Emphasise **in-the-moment feedback** and **interruption**. Those are the two things a video course cannot do.
- Never promise accent reduction or "perfect English". The promise is: *you already know it; learn to say it.*
- Keep the free/paid story honest: the free tier must be genuinely good, or the funnel collapses.

---

## 20. Copy bank (short lines that work on slides)

- Rehearse the interview before it decides your future.
- You know the answer. Now say it in the language that gets scored.
- It listens in your language. It scores in English.
- An examiner that knows your syllabus — and your resume.
- Feedback while you speak, not a week later.
- It does not teach you the concept. It teaches you to survive the question.
- Free for your viva. Ready for your placement.
- Every term you miss becomes the next thing you drill.
