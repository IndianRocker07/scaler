# DESIGN.md — Grill UI system

## 1. Direction
Minimal, flat and premium. Solid colours only: no mesh gradients, drifting blobs, backdrop blur, gradient fills or coloured glows. The Y2K and pixel theme is retired.

- **Flat bento.** Panels are solid white (or dark grey) cards with a hairline border and a subtle neutral shadow, on a flat canvas. Controls are white circular icon buttons that press crisply in.
- **Reference widget.** A semicircular tick-mark dial with a red indicator tick, a small red count badge, white round x / + buttons and dot-matrix numerals ("07"). These recur everywhere: `TickDial`, `--tick`, `.dot-num`.
- **Obnoxiously addictive.** Every hover lifts, every press squishes, and every release springs back past rest (`--ease-spring`). New text arrives Apple-Music-lyrics style.
- **One screen, no page scroll.** 100dvh. Only the conversation scrolls. Side panels scroll internally only when they overflow, with hidden scrollbars.

Two modes share the same layout:
- **Viva (free, light).** Canvas `#F7F7F5`, white cards, ink `#111111`.
- **Placement (Pro, dark).** `html[data-mode="placement"]`: canvas `#0B0B0C`, cards `#18181B`, ink `#F4F4F5`. Brand pastels are unchanged. Tokens re-theme in place.

### Brand colours (same in both modes)
| Token | Value | Role |
|---|---|---|
| `--mint` | `#D4F9B8` | Primary CTAs (Build rubric, Start), active mode pill/thumb, checklist done, mic listening, hit/verified |
| `--peri` | `#C9C1F8` | Secondary: PRO badges, keyword chips, secondary tags/panels, focus ring |
| `--pink` | `#F6B6F0` | Grill accents: keyword highlighter, "Say it like this" bridge, status tags (LIVE, Speaking) |
| `--on-color` | `#111111` | Text, icons and borders on any coloured fill |
| `--tick` | `#FF3B30` | Red indicator tick, small count badges, flag markers |
| `--icon-btn` | `#FFFFFF` | Circular icon buttons (x, +, mic face), #111 icon, hairline + subtle shadow, both modes |
| `--mint-soft` `--peri-soft` `--pink-soft` `--flag-soft` | `#EEFCE3` `#EEEBFD` `#FDE9FB` `#FFE3E0` | Flat tints |

**On-colour rule.** Pastels are fills only. Anything on a pastel is `#111111`; a pastel is never used as text on white or dark surfaces.
**Shadows rule.** Only subtle neutral elevation (`0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.05)`). Never coloured glows.
**Siri glow.** Kept, recoloured: `--siri-1..4` = mint, periwinkle, pink, periwinkle. A crisp animated edge stroke with a minimal soft halo, no haze layers. Dust particles are dark ink in light mode, light in dark mode, drifting toward `--peri` as they age.

## 2. Layout (`src/app/page.tsx` + `page.module.css`)
```
┌ TopBar (60px glass pill): mark · Grill · plan │ Viva | Placement ⚡Pro │ LIVE · Language ┐
├ Checklist 280 ┬ center 1fr (phase) ┬ Insights 320 ┤   gutter 14px
└ VoiceControl dock (138px) ─────────────────────────┘
SiriGlow (fixed, z 100) · UpgradeSheet (z 80) · ErrorToast (z 90)
```
- The center cell shows one view per phase: `setup` → UploadPanel, `connecting|live` → ConversationPanel, `scorecard` → Scorecard, `flash` → FlashGrill. Views cross-fade through `AnimatePresence mode="wait"` (blur + scale + lift).
- Each cell is a one-track grid, so a component fills it with `height:100%; min-height:0` and supplies its own card.
- **≤1200px:** the side columns shrink to 240 / 280px.
- **<960px:** the side panels become spring drawers, opened by the "Checklist" and "Insights" chips under the TopBar. Esc or the scrim closes them.
- The whole tree sits inside `<MotionConfig reducedMotion="user">`.

## 3. Tokens (`src/app/globals.css`)
| Group | Tokens |
|---|---|
| Page | `--bg` (flat canvas). Legacy `--bg-grad` = `--bg`; `--blob-1..3` = transparent |
| Text | `--ink`, `--ink-2`, `--ink-3`, `--ink-inverse` |
| Surfaces | `--surface`, `--surface-strong`, `--surface-solid` (all flat card colour), `--surface-sunken` (inset well), `--hairline`, `--hairline-strong`, `--scrim` |
| Brand | `--mint`, `--peri`, `--pink`, `--on-color`, `--tick`, `--icon-btn`, `--*-soft` tints |
| Legacy aliases | `--accent`=mint, `--accent-2`=peri, `--accent-3`=pink, `--accent-ink`=#111, `--accent-grad(-strong)`=mint (flat), `--hit`=mint, `--bridge`=pink, `--flag`=tick, `--hit-soft`, `--bridge-soft` |
| Siri | `--siri-1` mint, `--siri-2` peri, `--siri-3` pink, `--siri-4` peri |
| Shape | `--r-xl` 28, `--r-lg` 20, `--r-md` 14, `--r-sm` 10, `--r-pill` |
| Depth | `--shadow-neu`, `--shadow-neu-press` (inset 0 1px 2px), `--shadow-float` (all neutral), `--blur-glass` 0, `--neu-face(-flat)` #FFF, `--focus-ring` (3px `--peri`) |
| Motion | `--ease-spring` (.34,1.56,.64,1), `--ease-out` (.22,1,.36,1), `--ease-in-out` (.65,0,.35,1), `--dur-1` 120ms, `--dur-2` 220ms, `--dur-3` 420ms |
| Type | `--font-sans` (Geist), `--font-dot` (Doto, dot-matrix numerals), `--font-mono` (Geist Mono). All are loaded with `next/font` in `layout.tsx` as `--font-geist`, `--font-doto` and `--font-geist-mono`. |
| Layout / z | `--gutter`, `--topbar-h`, `--z-drawer` 40, `--z-sheet` 80, `--z-toast` 90, `--z-glow` 100 |

Tailwind is no longer imported. All styling is plain CSS: globals plus co-located `*.module.css`.

## 4. Utilities (global classes)
- `.glass`: a flat bento card: `--surface`, hairline border, `--r-xl`, `--shadow-float`. No backdrop blur.
- `.neu-btn`: a round white icon button (#FFF, #111 icon, hairline, subtle shadow). Set its size with `--size` (default 44px). It lifts on hover and presses in on active.
- `.press`: scales to 0.96 on `:active` and springs back on release.
- `.scroll-soft`: an internal scroller whose scrollbar is hidden until hover.
- `.eyebrow`: an 11px uppercase label in `--ink-3`.
- `.dot-num`: Doto tabular numerals.
- `.lyric-in`: a one-shot lyric reveal (blur 10px → 0, lift .4em, brightness 1.5 → 1). Set the stagger with `--i` or `animation-delay`.
- `.sr-only`

## 5. Shared primitives (`src/components/ui/`)
- `Icon`: a 24px rounded stroke icon set (bolt, check, x, plus, chevronDown, arrowRight, globe, doc, upload, flame, sparkle, lock, mic, refresh, stop, alert, text).
- `RevealText`: a word-by-word lyric reveal. It's streaming-safe: only appended words animate, and their stagger restarts from 0. Change `resetKey` to replay the line.
- `TickDial`: the semicircular tick dial from the reference widget. Ticks fill in a cascade and a red indicator springs to the value. `tone` is `accent`, `hit` or `flag`, and children are centered under the arc.
- `CountUp`: a number that springs toward its value without re-rendering React.
- `useNow(ms, active)` and `formatClock(ms)`.
- `Button` (`src/components/Button.tsx`) has variants `default` (white), `primary` (flat mint), `mint`, `danger` and `ghost`. Sizes are `sm`, `md` and `lg`, and `square` makes a circular icon button.

## 6. Motion rules
- **Springs:** use `--ease-spring` or motion `type:"spring"` (stiffness 380–600, damping 22–34) for presses, thumbs, chips and popovers. Fades use `--ease-out`.
- **Press:** scale to 0.92–0.96 in `--dur-1`, then spring back over `--dur-3`.
- **Text:** new text reveals with the lyric effect. The current line is crisp and bright, and older lines settle to lower emphasis (`--ink-2` / `--ink-3`).
- **Mode switch:** the thumb is a shared `layoutId` that slides with a spring. Tokens cross-fade.
- **Reduced motion:** lyric reveals become plain fades, hover and press transforms are dropped, and `MotionConfig reducedMotion="user"` disables transform and layout animations in motion components.

## 7. Copy
Viva copy is short and friendly ("What's your viva on?"). Placement copy is terse ("What are we defending?", "No padding"). Technical terms always stay in English, even when the examiner replies in another language.
