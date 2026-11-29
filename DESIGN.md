# DESIGN.md — UI contract

## 1. Direction
Base style **Y2K Desktop** (design-selector, 2026-11-29). Default tweaks: density 1, motion 1, default radius, free fonts. Nothing borrowed, no user notes. The app is a late-90s pastel computer desktop. Every panel is a floating cream window with a 2px ink outline and a hard offset shadow. Type is pixel, and the HUD is a set of desktop windows.

**Adapting the original palette brief.** The PROJECT brief asked for a stark black HUD with yellow, cyan and coral. Y2K Desktop replaces that. The three signal colours stay as *semantic* colours for keyword states:
- highlighter `#FFE853`
- verified `#4ECDC4`
- alert `#FF6B6B`

The two modes map to the style's two themes:
- **Viva (free)** uses the day desktop: pink `#f8d3d3`, cream windows, friendly.
- **Placement (Pro)** uses the night desktop: deep violet `#2b2147` with lavender outlines and a hot-pink accent. It's darker and more intense, and it keeps the spirit of the original black HUD.

Switching mode re-skins the whole desktop in `steps(4)`. The layout doesn't change.

## 2. Principles
- **The screen is a desktop.** The top is a menubar with the logo, the **mode switcher**, the plan badge and a live clock. The bottom is a **dock tray** with the voice orb, mic, end and timer. The center holds the session windows.
- **Every panel is a window with a file-like title:**
  - `Rubric.hud` holds the keyword chips
  - `Transcript.log`
  - `Examiner.exe` holds the examiner's current line
  - `Bridge.txt` is the English bridge card, styled as a yellow sticky or alert
  - `Score.card`
  - `FlashGrill.exe`
  - `Upload.dlg`
- **Hard and honest.** Outlines are 2px. Shadows are hard and unblurred. There are no gradients, no glass and no blur.
- **Motion moves in steps, not tweens.** Pop-ins use `steps(4)`, and the highlighter sweeps in steps too.
- **Playful but useful.** Copy is short and friendly in Viva and terse and pointed in Placement. Stickers say things like "LIVE", "⚡PRO" and "REPEAT THIS".

## 3. Tokens
Wire these as CSS custom properties in `src/app/globals.css` under `:root[data-mode="viva"]` and `:root[data-mode="placement"]`, and expose them in the Tailwind theme as `ds-*`.

| Token | Viva (day) | Placement (night) |
|---|---|---|
| `--ds-bg` | #f8d3d3 | #2b2147 |
| `--ds-surface` | #fff6e4 | #3a2d5e |
| `--ds-surface2` | #ffe479 | #d9b84a |
| `--ds-fg` | #1c1520 | #fbeaff |
| `--ds-muted` | #7d6670 | #b9a6d6 |
| `--ds-border` | #1c1520 | #fbeaff |
| `--ds-accent` | #8fe9c9 | #ff8fc6 |
| `--ds-accent-fg` | #1c1520 | #2b2147 |
| `--ds-pink` | #ffb5c9 | #c2569a |
| `--ds-blue` | #86b4f2 | #4f6fd0 |
| `--ds-dot` | rgba(28,21,32,.16) | rgba(251,234,255,.14) |
| `--hl-yellow` (highlighter) | #FFE853 | #FFE853 |
| `--ok-cyan` (verified) | #4ECDC4 | #4ECDC4 |
| `--alert-coral` (flagged) | #FF6B6B | #FF6B6B |

These stay the same in both modes:

| Token | Value |
|---|---|
| radius | sm 2px, md 6px |
| shadow | sm `2px 2px 0`, md `3px 3px 0`, lg `5px 5px 0` in `--ds-border` |
| border | 2px solid |
| motion | fast 90ms, base 160ms, slow 320ms; ease `steps(4,end)`, emphasis `steps(2,end)` |
| space | 4, 8, 12, 16, 20, 24, 32, 48, 72 |

Keyword chips always use `#1c1520` text when sitting on yellow, cyan or coral. That keeps contrast at AA in both modes.

## 4. Typography
- Load the fonts with `next/font/google`:
  - Display: **Silkscreen** 400/700, for titles, window bars, buttons and caps labels at 9–13px.
  - Body: **Pixelify Sans** 400–600 at 17px base. The transcript uses 20px with line-height 1.45 for readability.
  - Mono: **VT323**, for the timer, clock, latency readouts, scores and status bars at 17–22px.
- Headlines are sentence case. Caps are only for tiny labels.
- Set `-webkit-font-smoothing: none` on display and mono only. Body text keeps smoothing for legibility.

## 5. Layout
The page is a full-viewport grid with three rows:
- menubar: 44px, fixed
- desktop: `1fr`, the only scroll area
- dock: about 110px, fixed

**Menubar**, left to right:
- Pixel logo `GRILL.SYS`
- Centred **mode switcher**. This is a folder-tab, ChatGPT/Codex-style segmented control. It has two tabs, `Viva` and `Placement ⚡PRO`, sharing a 2px-outlined tray. The active tab fills with `--ds-accent` and slides in `steps(3)`.
- Right side: plan chip, latency readout (VT323), clock.

**Desktop on wide screens (≥1100px)** is a 12-column grid inside a 1180px container:
- `Rubric.hud`: full width, top. It holds the keyword chip wall and a checkpoint progress strip of checker bars.
- `Transcript.log`: 8 columns, tall, centre. Live partials appear in muted colour and finals in `--ds-fg`, with inline highlights.
- `Examiner.exe`: 4 columns, to the right. It shows the examiner caption and a thinking/speaking state, and is nudged down 20px and rotated 0.8deg.
- `Bridge.txt`: a yellow sticky window. It pops over the transcript's bottom-right corner when `english_bridge` arrives, rotated -1.5deg. It reads: "You said → Say it like" with the canonical keywords bold.

**Desktop under 900px:** windows stack in one column, rotation and dragging are off, and window padding drops to 12px.

Before a session, the desktop shows `Upload.dlg` (a drop zone with "Use demo rubric") and a short "How it works" window.

After the session, `Score.card` and `FlashGrill.exe` replace the transcript area.

**Dock tray:** a window-style tray centred at the bottom with:
- left: timer (VT323) and state label
- centre: **voice orb**, a big 88px pixel orb on canvas, Bayer-dithered, that pulses with mic or TTS level
- right: mic button (62px square, mint) and end button (coral)
- far right: Flash-Grill button, enabled after the session

## 6. Components
- **Window** `<Window title tone="default|focus|sticky|alert" status? actions?>`
  - 30px title bar with pinstripes
  - square close box on the left, yellow zoom box on the right
  - centred Silkscreen title on a surface chip
  - the focused window gets a pink title bar (`--ds-pink`)
  - optional status bar at the bottom in VT323
- **Button**: 42px tall, 2px border, 6px radius, 3px hard shadow, Silkscreen caps at 12px. Hover lifts 1px. Active presses 3px and drops the shadow. Variants are primary (accent), danger (coral), ghost (dashed, no shadow).
- **KeywordChip**: square corners, 2px ink border, 12px Silkscreen text (canonical keyword), weight shown as 1–3 pixel pips. It has four states:

  | State | Look |
  |---|---|
  | idle | surface fill |
  | **hit** | yellow highlighter bar sweeps left to right behind the text in `steps(6)` over 360ms, then holds for 600ms |
  | **verified** | cyan fill with a pixel tick |
  | **flagged** | coral fill with a 2-step shake |

- **Checker bar**: progress for checkpoint coverage, hit rate, the Flash-Grill timer and the preloader.
- **Sticker**: tilted yellow tag with a 2px border, e.g. "LIVE", "⚡PRO", "MISSED".
- **Pixel icons**: 8×8 character maps rendered as SVG rects (mic, stop, bolt, doc, flame, check). No icon font.
- **UpgradeSheet**: a dialog window ("Placement.exe needs Pro"), with "Start Pro trial" as the primary button and Cancel as ghost.

## 7. Imagery and motion
- **Desktop background:** dot grid (18px).
- **Voice orb:** a canvas at about 44×44 logical pixels, scaled up with `image-rendering: pixelated`. It renders a dithered sphere in 4 colours. It animates at about 12fps while active and pauses when idle. Orb states:

  | State | Look |
  |---|---|
  | listening | accent ring |
  | thinking | rotating checker |
  | speaking | pink / ditherMid |
  | interrupted | coral flash |

- **Window entrances:** pop `scale(.9)→1` in `steps(4)` over 320ms.
- **Mode switch:** background and tokens swap via a 4-step dissolve.
- **No preloader.** It would get in the way of a real-time tool.
- Everything scales with `--ds-motion`. `prefers-reduced-motion` turns off pop-ins and orb animation, but highlight state changes still apply instantly.

## 8. Do / Don't
**Do**
- 2px outlines and hard shadows everywhere.
- Every panel is a titled window.
- File-like names.
- Keep transcript text big and readable.
- Keyword states must be recognisable at a glance by colour *and* icon.
- Visible focus ring: a 2px dashed accent outline with a 2px offset.

**Don't**
- Blur shadows, gradients, glass or bevels.
- Caps in body copy or the transcript.
- More than three pastels in one window.
- Let the dock hide content: the desktop gets bottom padding.
- Animate the layout while the user is speaking.

## 9. Stack
- Next.js App Router, Tailwind with the tokens above, `next/font/google` (Silkscreen, Pixelify Sans, VT323), zustand.
- No UI or animation libraries. CSS `steps()` and small canvas components cover it.
- Snippets to use: the dot-grid body, `.win`/`.bar` pinstripes, the checker bar (`repeating-conic-gradient`), Bayer dither, pixel icon maps (see the design-selector spec's `stack.md`).
