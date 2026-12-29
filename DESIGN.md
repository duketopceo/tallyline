---
version: 1.0.0
name: tallyline-design-system
description: "An operator-first console for following agents, on web and iPhone. Each project lands on one Follow screen that shows plan units, live runs, pull requests with CI, the roadmap phase and shipped versions, and a run that needs an answer is pinned at the top. The Dispatch direction uses a warm graphite canvas (#090806) and warm chalk light surfaces (#f6f3ee); a four-step surface ladder carries elevation with fewer borders, and a single 1px silver lining marks only the edge that carries state or action. The single chromatic accent is signal azure (#339fee), reserved for primary actions, links, focus, and the four-point glint glyph that marks agent provenance. Status is a fixed 4-color system (red / amber / green / neutral); blue is never a status color. Typography is Atkinson Hyperlegible Next for UI and Commit Mono for IDs, timestamps, code and numeric columns, tuned to 13px body density with 32–40px rows on pointer layouts and 44pt hit regions on touch. Motion is 120–180ms on one easing, for state changes only, with no springs. Depth comes from hairlines, not shadows. The lining is functional decoration: it is literally brightest where things go wrong, and a lit lining always ships with a recommended action."

colors:
  # --- Dark theme (default) ---
  accent: "#339fee"
  accent-hover: "#59b5ff"
  accent-pressed: "#1c8fdd"
  accent-soft: "rgba(51,159,238,0.14)"
  on-accent: "#0b0907"
  ink: "#e7e4e1"
  ink-muted: "#cec9c3"
  ink-subtle: "#a39d98"
  ink-tertiary: "#98938e"
  ink-disabled: "#77726d"
  control: "#7d7873"
  canvas: "#090806"
  surface-1: "#110e0b"
  surface-2: "#191511"
  surface-3: "#221c16"
  surface-4: "#2b231c"
  lining-faint: "#27231f"
  lining: "#46423d"
  lining-strong: "#7d7873"
  lining-bright: "#d7d1cc"
  status-urgent: "#f06a6a"
  status-attention: "#f59e0b"
  status-healthy: "#10b981"
  status-neutral: "#9ca3af"
  status-urgent-soft: "rgba(240,106,106,0.14)"
  status-attention-soft: "rgba(245,158,11,0.14)"
  status-healthy-soft: "rgba(16,185,129,0.14)"
  status-neutral-soft: "rgba(156,163,175,0.14)"
  glint: "#339fee"
  glint-silver: "#d7d1cc"
  overlay: "rgba(2,1,1,0.72)"
  scrim: "rgba(2,1,1,0.5)"
  # --- Light theme (inverse, secondary) ---
  light-canvas: "#f6f3ee"
  light-surface-1: "#fffdfa"
  light-surface-2: "#efece7"
  light-surface-3: "#e8e5e0"
  light-surface-4: "#e0ded9"
  light-ink: "#1b1814"
  light-ink-muted: "#393228"
  light-ink-subtle: "#585147"
  light-lining-faint: "#dfd8cb"
  light-lining: "#b5ada1"
  light-lining-strong: "#7a7267"
  light-lining-bright: "#332c23"
  light-accent: "#005eb7"
  light-accent-hover: "#0053a3"
  light-status-urgent-ink: "#b91c1c"
  light-status-attention-ink: "#92400e"
  light-status-healthy-ink: "#036149"
  light-status-neutral-ink: "#4b5563"

typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.4px
  headline:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.2px
  title:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: 0
  body:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  body-strong:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: 0
  caption:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0.1px
  micro:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: 0.4px
  button:
    fontFamily: "Atkinson Hyperlegible Next"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: 0.1px
  mono:
    fontFamily: "Commit Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: 0
  mono-sm:
    fontFamily: "Commit Mono"
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0

rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 10px
  xl: 14px
  pill: 9999px
  full: 9999px

spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  section: 64px

density:
  row-compact: 32px
  row: 36px
  row-comfortable: 40px
  row-padding-x: 12px
  row-padding-y: 8px
  sidebar-width: 232px
  palette-width: 640px
  detail-pane-max: 720px
  follow-master-width: 440px
  touch-hit-min: 44px

shadows:
  none: "none"
  overlay: "0 8px 28px rgba(0,0,0,0.50), 0 0 0 1px rgba(90,98,112,0.9)"
  tooltip: "0 4px 12px rgba(0,0,0,0.40)"
  light-overlay: "0 8px 28px rgba(21,25,35,0.16), 0 0 0 1px rgba(163,170,182,0.6)"

motion:
  duration-fast: 120ms
  duration-base: 150ms
  duration-slow: 180ms
  pulse: 1600ms
  ease-standard: "cubic-bezier(0.2, 0, 0, 1)"
  reduced: "0ms"

components:
  issue-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    height: "{density.row}"
    padding: "0 12px"
    borderBottom: "1px solid {colors.lining-faint}"
  issue-row-hover:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "0 12px"
  issue-row-selected:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xs}"
    padding: "0 12px"
  issue-row-blocked:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "0 12px"
    borderBottom: "1px solid {colors.lining-bright}"
  card-panel:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    border: "1px solid {colors.lining}"
  card-panel-attention:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    border: "1px solid {colors.lining-bright}"
  status-pill:
    backgroundColor: "{colors.status-neutral-soft}"
    textColor: "{colors.status-neutral}"
    typography: "{typography.micro}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
    height: 20px
  badge-id:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.mono-sm}"
    rounded: "{rounded.xs}"
    padding: "1px 6px"
    border: "1px solid {colors.lining-faint}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: 32px
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
  button-primary-pressed:
    backgroundColor: "{colors.accent-pressed}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: 32px
    border: "1px solid {colors.lining}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.status-urgent}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: 32px
    border: "1px solid {colors.lining}"
  button-sm:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
    height: 28px
    border: "1px solid {colors.lining}"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    height: 32px
    width: 32px
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
    height: 32px
  text-input:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
    height: 32px
    border: "1px solid {colors.lining}"
  text-input-focused:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    border: "1px solid {colors.lining-strong}"
  keycap:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.mono-sm}"
    rounded: "{rounded.xs}"
    padding: "1px 5px"
    height: 18px
    border: "1px solid {colors.lining-faint}"
  command-palette:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    width: "{density.palette-width}"
    shadow: "{shadows.overlay}"
    border: "1px solid {colors.lining-strong}"
  command-palette-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
    height: 40px
  command-palette-row-active:
    backgroundColor: "{colors.surface-3}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
  skeleton-block:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.xs}"
  hairline-section:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    borderTop: "1px solid {colors.lining-faint}"
  follow-needs-input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xs}"
    padding: "8px 12px"
    border: "1px solid {colors.lining-bright}"
  sparkle-glint:
    color: "{colors.glint}"
    size: 16px
  empty-state:
    backgroundColor: "transparent"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.body}"
    padding: "48px 24px"
  error-panel:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    border: "1px solid {colors.lining-bright}"
---

> **This is the v1 contract (`1.0.0`, released as `design-v1.0.0`; history in `docs/design/CHANGELOG.md`).** Every screen on web and iOS is checked against it. Authority order: the owner rules in the program plan, then this file, then the program plan's technical decisions, then existing code conventions. The nine frontend-craft rules are cited by number in the Enforcement Map. The Enforcement Map says which gate checks which rule and which rules stay review-only.
>
> **Rules live in [docs/design/silver-lining.md](docs/design/silver-lining.md).** This file holds token values; the foundation document holds the rules they serve (theme engine, contrast floors, interaction, performance budgets, long-session comfort, agent-native patterns and the CI gates). When they disagree, the foundation document wins and this file gets fixed.
>
> **Color values are generated.** The dark, light and high-contrast values below come from `packages/silver-lining` (OKLCH generator, clamped to the section 3 contrast floors); `pnpm --filter @tallyline/silver-lining test` fails if they drift by more than ΔE 2. The earlier hand-picked dark values broke the 16:1 ink ceiling and the 12:1 floor on `surface-4`, so they were replaced with the generated ones (2026-10-11).


## Overview

tallyline is a self-hostable, agent-native issue tracker — humans and AI agents work the same board. The owner's main job in it is following agents: each project opens on one Follow screen (see Information Architecture and The Follow Screen). The mark is four tally strokes struck through by a signal-azure line — work counted, lined off. The interface concept is **the silver lining** — every card, row, and panel wears a 1px metallic hairline (`{colors.lining}` family), and that lining literally brightens (`{colors.lining-bright}`) wherever the system needs attention: a blocked issue, a failed agent run, a stale sync. Functional decoration — the lining is brightest where things go wrong.

The default surface is a warm graphite operator console (`{colors.canvas}` #090806, low-chroma warm tint) built for density: 13px body, 36px rows, 8–12px in-row padding, one level of elevation maximum. The Dispatch direction uses a warm chalk light theme (`#f6f3ee`), stronger type hierarchy, and fewer borders. The single chromatic accent is **signal azure** `{colors.accent}` (#339fee) — electric blue-azure at ~208° hue, deliberately a full cyan-step away from the indigo-lavender family common to this product category; it reads as "action," never as "status." Status is the fixed four-color system (`{colors.status-*}`), and blue is never a status color.

The second signature is the **glint** — a four-point sparkle glyph (`{component.sparkle-glint}`) that means exactly one thing: *an agent touched this*. Agent-filed issue, agent comment, agent-shipped PR — the glint marks provenance. It is sparse by rule: never decorative, never animated, never a shimmer.

**Key Characteristics:**
- **Dark-first operator console** — warm graphite canvas, four-step surface ladder, one level of card elevation.
- **The silver lining** — 1px metallic hairline on every container; `lining-bright` on attention states, always paired with a status color and a recommended action.
- **Signal azure accent** — `{colors.accent}` only on primary actions, links, focus rings, and the glint. Nowhere else.
- **Fixed 4-color status** — red `#f06a6a` urgent/blocked, amber `#f59e0b` attention/pending, green `#10b981` healthy/done, neutral `#9ca3af` inactive/archive. No fifth status color, ever.
- **Glint = agent provenance** — a 4-point star, rendered at 12/16/20px, always static.
- **Density as a feature** — `{density.row}` 36px default (32 compact / 40 comfortable), 4px spacing base, hairlines instead of shadows.
- **Atkinson Hyperlegible Next + Commit Mono** — UI and provenance-of-data (IDs, SHAs, branch names, tabular numerals) respectively. Deliberate licensed picks, never platform defaults.

## Colors

### Brand & Accent
- **Signal Azure** (`{colors.accent}` — `#339fee`): the only chromatic accent. Primary action fill, inline links, focus ring, active-nav indicator, and the glint glyph. ~7.0:1 contrast on `{colors.canvas}`.
- **Azure Hover** (`{colors.accent-hover}` — `#59b5ff`): lighter azure — hovered primary CTA, hovered link.
- **Azure Pressed** (`{colors.accent-pressed}` — `#1c8fdd`): pressed/active fill.
- **Azure Soft** (`{colors.accent-soft}` — `rgba(51,159,238,0.14)`): translucent azure wash — selected row background, active nav item, "this thing is targeted" state.
- **On Accent** (`{colors.on-accent}` — `#0b0907`): text/icons on azure fills — warm near-black, not white (azure at ~6.9:1 against warm near-black vs ~2.9:1 against white).

### Surface (dark, default)
- **Canvas** (`{colors.canvas}` — `#090806`): app background. Warm graphite, never true `#000`.
- **Surface 1** (`{colors.surface-1}` — `#110e0b`): cards, panels, inputs. The workhorse lift.
- **Surface 2** (`{colors.surface-2}` — `#191511`): raised panels — command palette, popovers, hover-state fills.
- **Surface 3** (`{colors.surface-3}` — `#221c16`): nested insets — code blocks, quote panels, active palette rows.
- **Surface 4** (`{colors.surface-4}` — `#2b231c`): deepest lift — pinned/sticky regions inside panels.
- **Overlay** (`{colors.overlay}` — `rgba(2,1,1,0.72)`): scrim behind palette/dialogs.

### The Silver Lining
The lining is a separate border system from generic dividers. Generic dividers use `lining-faint`; the **lining** tokens are the signature edge.

- **Lining Faint** (`{colors.lining-faint}` — `#27231f`): inner table rules, row bottom borders, quiet separators. Structurally present, visually recessive.
- **Lining** (`{colors.lining}` — `#46423d`): the default 1px metallic hairline on every card, panel, input, and bordered button. Dull silver at rest — a warm grey that reads as metal, not as a color.
- **Lining Strong** (`{colors.lining-strong}` — `#7d7873`): hover/focus strengthening of the same edge; outer border of floating surfaces (palette, menus).
- **Lining Bright** (`{colors.lining-bright}` — `#d7d1cc`): the lit lining. Bright silver — used ONLY when a surface enters an attention state (blocked, failed, overdue, conflict). The brightening is the decoration-as-signal: the edge of the thing that needs you literally shines. A `lining-bright` state is never naked — it always carries a status color (dot/pill) AND a recommended action (button or `Cmd+K` action).

### Text
- **Ink** (`{colors.ink}` — `#e7e4e1`): titles, emphasized body, selected states.
- **Ink Muted** (`{colors.ink-muted}` — `#cec9c3`): secondary text, palette row text.
- **Ink Subtle** (`{colors.ink-subtle}` — `#a39d98`): metadata, timestamps, placeholders, unselected nav. ~7.5:1 on canvas — minimum for body text (floor 4.5:1).
- **Ink Tertiary** (`{colors.ink-tertiary}` — `#98938e`): footnotes, decorative-only text. 6.6:1 on canvas (floor 4.5:1). Disabled text uses `{colors.ink-disabled}` (floor 3:1, never the only signal).

### Status — the fixed 4-color system
Pinned values; do not author alternates for the dark theme (all four pass ≥4.5:1 as text on canvas).

| Token | Value | Meaning |
|---|---|---|
| `{colors.status-urgent}` | `#f06a6a` | Urgent / blocked / failing |
| `{colors.status-attention}` | `#f59e0b` | Attention / pending / stuck |
| `{colors.status-healthy}` | `#10b981` | Healthy / complete / shipped |
| `{colors.status-neutral}` | `#9ca3af` | Inactive / archived / not started |

- **`*-soft` variants** (`rgba(…,0.14)`): pill/badge backgrounds — status color at low alpha on the surface, never a solid fill behind text.
- Status is always **dot + label** or **icon + label**, never color alone (a11y: status must survive monochrome rendering).
- **Blue is never a status color.** Azure = action. There is no "info" status; informational meta uses `ink-subtle`.

### Inverse theme (light, secondary)
A complete inverse set for documentation, emails, print-exported issues, and the optional light mode. Applied as a theme swap — token names map 1:1 with `light-` prefixes on values.

- **Light Canvas** (`{colors.light-canvas}` — `#f6f3ee`): warm chalk, not pure white.
- **Light Surface 1–4** (`#fffdfa` → `#efece7` → `#e8e5e0` → `#e0ded9`): cards rise to warm white; insets sink a step darker.
- **Light Ink** (`{colors.light-ink}` — `#1b1814`) / **Muted** (`#393228`) / **Subtle** (`#585147`).
- **Light Lining** (`{colors.light-lining}` — `#b5ada1`): warm silver — the resting hairline on light. **Faint** `#dfd8cb`; **Strong** `#7a7267`; **Bright** `{colors.light-lining-bright}` `#332c23` (on light, "lit" reads as darker-contrast silver).
- **Light Accent** (`{colors.light-accent}` — `#005eb7`, hover `#0053a3`): contrast-clamped azure, ~6.3:1 on `#fffdfa` — hue-stable across themes; only lightness moves.
- **Light status ink**: `#b91c1c` / `#92400e` / `#036149` / `#4b5563` for status text on light; the pinned 500-values remain the dot/indicator colors.

## Typography

### Font Family
- **Atkinson Hyperlegible Next** — all UI text, self-hosted via `@fontsource/atkinson-hyperlegible-next` (weights 400/500/600/700, true italics). Chosen for character discrimination at small sizes over long sessions — it is the anti-template pick, deliberately not Inter/Geist/system-ui. `font-feature-settings: "kern"` globally.
- **Commit Mono** — issue IDs (`TLY-1234`), commit SHAs, branch names, inline code, keycap legends, log/console output, and tabular numerals anywhere (counts, estimates, durations — numerals that describe data are data). Self-hosted via `@fontsource/commit-mono` (400/500/700). Fallback `ui-monospace, SF Mono, Menlo`.
- Fallback stack for Atkinson: `system-ui, -apple-system, "Segoe UI", sans-serif`.

### Hierarchy

| Token | Size | Weight | Line Height | Tracking | Use |
|---|---|---|---|---|---|
| `{typography.display}` | 24px | 600 | 1.25 | -0.4px | Page titles, empty-state headlines |
| `{typography.headline}` | 17px | 600 | 1.35 | -0.2px | Panel/modal titles, section heads |
| `{typography.title}` | 15px | 500 | 1.4 | -0.1px | Issue titles, card titles |
| `{typography.body-lg}` | 14px | 400 | 1.55 | 0 | Detail-view prose, comment bodies |
| `{typography.body}` | 13px | 400 | 1.5 | 0 | Default UI text, list rows |
| `{typography.body-strong}` | 13px | 500 | 1.5 | 0 | Emphasis, selected row, table headers |
| `{typography.caption}` | 12px | 400 | 1.4 | 0.1px | Metadata, timestamps, secondary labels |
| `{typography.micro}` | 11px | 500 | 1.3 | 0.4px | Pill labels, overlines (may set uppercase) |
| `{typography.button}` | 13px | 500 | 1.25 | 0.1px | All button labels |
| `{typography.mono}` | 12px | 400 | 1.45 | 0 | Issue IDs, code, SHAs, branches |
| `{typography.mono-sm}` | 11px | 400 | 1.4 | 0 | ID chips, keycap legends |

### Principles
- **13px is the body.** This is a console, not a document. `body-lg` 14px is for long-form reading surfaces (issue description, comments) only.
- **Negative tracking lives on display sizes only** (-0.4px at 24px, fading to 0 at body). Micro/pill labels take *positive* tracking (+0.4px) — the contrast marks them as taxonomy.
- **Inter and Roboto are banned**, on web and iOS. A distinct UI face plus a mono face is the rule.
- **Mono is provenance-of-data.** Anything machine-identified — IDs, SHAs, branches, durations in logs — and any tabular numeral (counts, estimates, durations) is Commit Mono. Issue keys are always mono, never the UI face.
- **Weight range is narrow** (400/500/600). No 700+; hierarchy comes from size and ink color, not heavier weights.

## Layout

### Density (the numbers are the product)
- **Rows:** `{density.row}` 36px default, `{density.row-compact}` 32px, `{density.row-comfortable}` 40px. Row content: `{density.row-padding-x}` 12px horizontal, `{density.row-padding-y}` 8px vertical.
- **Padding inside rows/cards:** 8–12px in rows, 16px (`{spacing.lg}`) in cards. Nothing in a list view gets 24px.
- **Borders:** 1px, always. No 2px borders except the 2px focus ring.
- **Elevation:** at most 1 level — a panel on canvas. No card-on-card nesting; inner regions use `{colors.surface-3}` insets or `lining-faint` rules.

### Spacing System
- **Base unit:** 4px. Tokens: `{spacing.xxs}` 2 · `xs` 4 · `sm` 8 · `md` 12 · `lg` 16 · `xl` 24 · `xxl` 32 · `section` 64.
- Section rhythm is `{spacing.section}` 64px — tighter than marketing cadence; this is an app shell.

### Grid & Panes
- **App frame:** left sidebar `{density.sidebar-width}` 232px on `{colors.canvas}`; list column; detail pane (`{density.detail-pane-max}` 720px max) that either docks right (wide) or pushes over the list (narrow).
- **List+detail is the canonical layout** — inbox/board → detail. Board columns are fixed 300px with `{spacing.md}` gutters.
- **Command palette:** centered overlay, `{density.palette-width}` 640px, top ~18% of viewport.
- Max content width for detail prose: 720px — long lines hurt scan speed.

## Information Architecture

Binds R1, R2. The app is organised around one job: following agents through plans, runs, PRs, CI and releases. Each project lands on its Follow screen. Everything else supports it.

### Web route map

The sidebar is data (`apps/web/lib/sidebar-nav.ts`), has exactly four sections in this order, and its `g` hints come from `goto-map.ts`. A route that is not in this table does not get a sidebar item.

| Section | Item | Route | `g` hint | Badge |
|---|---|---|---|---|
| Following | Overview | `/overview` | `g o` | none |
| Following | One row per project (newest 8, plus the open project) | `/projects/:id` | none | `N waiting` (status-urgent) then `N live` (status-healthy); each hidden at zero |
| Following | View all N (when more than 8) | `/overview` | none | none |
| Work | My issues | `/my-issues` | `g i` | none |
| Work | Inbox | `/notifications` | `g n` | unread count |
| Work | Triage | `/triage` | `g t` | triage count |
| Work | Review | `/review` | `g r` | review count |
| Work | Board | `/board` | `g b` | none |
| Work | Issues | `/issues` | `g a` | none |
| Work | Support | `/support` | `g u` | none |
| Work | Saved views (capped list after Support) | `/issues?<filters>` | none | none |
| Planning | Roadmap | `/roadmap` | `g p` | none |
| Planning | Cycles | `/cycle` | `g c` | none |
| Planning | Insights | `/insights` | `g s` | none |
| Planning | Activity | `/activity` | `g e` | none |
| Settings | Settings (owners and admins) | `/settings` | `g ,` | none |

Routes outside the sidebar:

| Route | Purpose |
|---|---|
| `/` | Signed-out landing; signed-in visitors reach the app through the sidebar routes |
| `/issues/:key` | Issue detail, hosts the per-issue session timeline |
| `/projects` | Redirects to `/overview` |
| `/welcome` | First-run checklist |
| `/settings/*` | `workspace`, `members`, `invites`, `projects`, `labels`, `cycles`, `agents` (+ `connect`), `tokens`, `devices`, `integrations`, `providers`, `ai` (+ `openrouter`), `usage`, `dev-inbox`, `appearance`, `account`. `appearance` and `account` are also reachable from the profile menu for every role |
| `(auth)/*` | `login`, `bootstrap`, `device`, `forgot-password`, `reset-password`, `verify-email`, `join/:token`, `link`, `oauth/consent`, `workspaces` |
| `(legal)/*` | `privacy`, `terms`, `security`, `status` |

Rules:
- The workspace overview (`/overview`) lists projects with their live and waiting run counts. A row opens that project's Follow screen.
- A project row in the sidebar is the current item on every `/projects/:id` route. Overview stays current only when the open project is not in the capped list.
- Waiting and live badges cover the active workspace only. They update from the workspace event stream and carry text ("2 waiting"), never a bare dot.
- Settings keeps its own sub-navigation inside `/settings`. It never adds sidebar items.

### Project sub-nav

A project page has a sticky header with the project name and one row of text tabs. The tabs are links, not client state, so each has a URL and survives reload.

| Tab | Route | Notes |
|---|---|---|
| Follow | `/projects/:id` | Default landing. See The Follow Screen |
| Issues | `/issues?project=:id` | The existing list with the project filter applied |
| Board | `/board?project=:id` | The existing board with the project filter applied |
| Roadmap | `/roadmap?project=:id` | The workspace roadmap focused on the project's milestones |
| Settings | `/settings/projects` | Owners and admins only |

### Deep links

One shape selects anything on the Follow screen: `/projects/:id?sel=<kind>:<ref>`.

| `sel` value | Selects |
|---|---|
| `run:<sessionId>` | A run, opened in the detail pane |
| `unit:<planPath>:<unitId>` | A plan unit; `planPath` is URL-encoded |
| `pr:<repo>#<n>` | A pull request; `repo` is `owner/name`. The whole value is URL-encoded, so `#` is sent as `%23` (`?sel=pr:owner%2Frepo%23123`); build it with `URLSearchParams`, never by string concatenation |

`/projects/:id?run=<sessionId>` is accepted as a short form and is rewritten to `?sel=run:<sessionId>` on load, so a run can be linked in one parameter. The app emits only `?sel=`. An unknown or stale `sel` shows the default detail view plus an inline note ("That run is no longer on this project") and never an error page. Push notifications open the Following tab only, because the push payload carries no entity id.

### iOS tabs

| Tab | Root | Notes |
|---|---|---|
| Following | Workspace overview: projects with live and waiting counts | Project row opens the project's Follow screen. Roadmap opens from the Follow header. This tab replaces Home, Now and Projects |
| Issues | Issue list | My issues, saved views and issue detail |
| Review | Review queue | Unchanged |
| Search | Search | Trailing tab; keeps the system search affordance |

Settings opens from the profile button in every tab's toolbar, as a sheet. It is not a tab. Command-1 to Command-4 select the four tabs in order. Notification taps open the Following tab. Offline, the Following tab shows the last snapshot marked "as of <time>" and nothing in it is editable.

## The Follow Screen

Binds R3, R4, R5, R18 and KTD17. It is the project landing page on web and iOS. It answers one question: what are my agents doing on this project, and what shipped?

### Structure

One master-detail layout on every platform.

- **Header** (sticky, 40 px): project name in `headline`, bound repo in mono, the project sub-nav, then the toolbar. The toolbar holds the stream indicator, the last refresh time (tabular, "Updated 12s ago", absolute time in `title`), and an icon button that refetches.
- **Master column** (`{density.follow-master-width}` 440 px, scrolls on its own) holds hairline sections in this order: Needs input, Runs, Plans, Pull requests, Roadmap phase, Versions. The CI panel is not a separate section. It renders as the CI badge in each pull request row and loads on its own endpoint.
- **Detail pane** takes the remaining width, with content capped at `{density.detail-pane-max}`. It shows the selection:
  - a **run**: the existing session timeline and its answer flow, so the owner answers without leaving Follow;
  - a **unit**: goal, files, issue, runs, PRs;
  - a **PR**: checks, linked unit, runs.
- **Nothing selected:** the detail pane shows the pinned run, else the newest live run, else a project summary (plan count, units by status, last release). It is never blank.
- **Narrow layouts:** below 1024 px the master column is full width and the detail pane opens as a push-over sheet. Below 480 px selection pushes a route. `Esc` or Back returns to the list with the selection and scroll position kept.
- **No cards.** Panels are hairline sections (`lining-faint` top rule, `body-strong` heading, count in mono). Rows are 36 px. The only `lining-bright` edge is on a run that needs input.

### Run grouping

Runs appear only in the Runs panel and the Needs input block.

```text
pinned:   status = awaitingInput                 always first, in Needs input, with the question
live:     status in {pending, active, stopping}  pending for more than 15 min shows as "Stuck"
recent:   status in {complete, error, stale}     endedAt within 24 h
grouping: plan, then unit, when the run's issue carries a plan ref; else "Runs outside a plan"
```

- A group header is the plan title (`body-strong`) with its source path in mono. A unit sub-header is `U3 Title`.
- Inside a group, live runs come before recent runs, newest activity first.
- Groups holding a live run come first, ordered by newest activity. "Runs outside a plan" is always last.
- A run row shows: status badge, glint and agent name, issue key (mono), last activity (relative), duration (tabular).
- A pinned run is excluded from its group so it never appears twice.
- Ended runs older than 24 hours are not listed. Live and `awaitingInput` runs stay listed (or pinned) whatever their age. The issue detail keeps full history.

### Needs input block

A run in `awaitingInput` is pinned at the top, above every panel. It is the single attention pattern: `lining-bright` edge, `status-urgent` badge "Needs input", and the action "Answer" (primary button). The block shows the question text from the elicitation activity. If that text is absent it reads "Waiting for input" and links to the session. Selecting the block opens the run in the detail pane with the answer field focused. A newly pinned run is announced once through a polite live region ("TLY-142 needs input"), and the project row in the sidebar gains a waiting badge.

### Live updates and freshness

- The web client refetches the core read, debounced, when an event for one of the project's issues arrives on the workspace stream. iOS refetches on appear, on pull-to-refresh and on foreground.
- A refetch keeps rows on screen. It never swaps them for skeletons.
- A failed refetch shows an inline stale banner at the top of the master column: "Couldn't refresh. Showing data from 12:04." with a Retry action. Rows stay.
- Stream indicator states are in the status table below. Offline on iOS shows the last snapshot marked "as of <time>", CI and Versions show Offline, and no control that writes is enabled.

### Keyboard map

Applies on web when focus is in the master column or the detail pane is closed. Every key is listed in the `?` sheet and the command palette.

| Key | Action |
|---|---|
| `j` / `k` or arrow down / up | Move to the next or previous row, across panels, skipping headers |
| `]` / `[` | Jump to the next or previous panel |
| `Enter` | Select the row: open it in the detail pane |
| `Esc` | Clear the selection; on a sheet, close it and return focus to the row |
| `o` | Open the selected item on GitHub (PR, or the unit's source) in a new tab |
| `r` | Refetch now |
| `Cmd/Ctrl+Enter` | Send the answer when the answer field is focused |
| `Cmd/Ctrl+K` | Command palette; includes "Go to project" and every key above |
| `?` | Shortcut sheet |

`j`/`k`, `Enter` and `Esc` follow the list rules in Accessibility. Focus is always visible. The selected row is `accent-soft`.

### Feed path

How data reaches this screen:

1. A `ce-plan` document becomes a plan through the existing `tallyline import-plan <path> --project <name> --scope <SCOPE>` command or the `import_plan` MCP tool. Both dry-run first and write nothing until applied. Each applied import is recorded with its source path, sha and time.
2. A `ce-work` or `lfg` run appears as a run when it executes through a Tallyline dispatch or the Tallyline agent plugin.
3. A run made outside Tallyline appears only as a PR link on the PRs panel. It has no run row.
4. CI, releases and tags are read from GitHub for bound repos only, on demand and cached. The data is read-only here.

### Status table

Every state maps to one of the four status colours or to neutral, and always carries a text label. Blue is never a status. Colour never carries meaning alone.

| Kind | State | Colour | Label |
|---|---|---|---|
| Unit | triage | neutral | In triage |
| Unit | queued (backlog, todo) | neutral | Queued |
| Unit | running (in progress) | attention | Running |
| Unit | in review | attention | In review |
| Unit | done | healthy | Done |
| Unit | dropped (canceled, duplicate) | neutral | Dropped |
| Unit | not imported | neutral | Not imported |
| Unit | removed from plan | neutral | Removed from plan |
| Unit | issue moved to another project | neutral | Moved to `<project>` (appended to the state label) |
| Run | awaitingInput | urgent | Needs input |
| Run | active | healthy | Live |
| Run | pending | neutral | Starting |
| Run | pending for more than 15 min | attention | Stuck |
| Run | stopping | attention | Stopping |
| Run | complete | healthy | Complete |
| Run | error | urgent | Failed |
| Run | stale | attention | Stale |
| CI | passing | healthy | Passing |
| CI | failing | urgent | Failing |
| CI | pending | attention | Pending |
| CI | no checks | neutral | No checks |
| CI | unavailable (permission) | neutral | CI unavailable — permission |
| CI | error | attention | CI error |
| CI | rate-limited | the cached state's colour | The cached label plus "as of `<time>`" |
| Panel | no bound repo | neutral | No repo bound |
| Stream | connected | healthy | Live |
| Stream | reconnecting | attention | Reconnecting |
| Stream | offline (iOS) | neutral | Offline, as of `<time>` |
| Milestone | complete | healthy | Complete |
| Milestone | open | neutral | `done/total` in mono |

A "Live" run and a "Running" unit can share a row group: the run is the agent, the unit is the work. A unit without a live run keeps its own state colour.

### Panel states

Each panel loads, empties and fails on its own (R5). A GitHub failure never touches Needs input, Runs, Plans or Pull requests. Loading is a skeleton that matches the panel's final rows: Needs input 1 row, Runs 4, Plans 6, Pull requests 3, Roadmap phase 2 lines and a bar, Versions 3.

| Panel | Empty message | Call to action | Error reason comes from |
|---|---|---|---|
| Needs input | Not shown when empty | none | Core read |
| Runs | "No agent runs on this project in the last 24 hours." | "Open issues" button (`/issues?project=:id`); text: "Assign an issue to an agent to start a run." | The core read's API error message |
| Plans | "No plan imported for this project." | Text with a copyable command: "Import a ce-plan document with `tallyline import-plan <path> --project <name> --scope <SCOPE>` or the `import_plan` MCP tool." | The core read's API error message |
| Pull requests | "No pull requests linked to this project's runs." | Text: "A PR appears when a run opens one or a PR link is added to an issue." | The core read's API error message |
| CI (in PR rows) | Per-PR label from the status table | "Retry" on CI error; none otherwise | The CI endpoint's per-PR state, else its API error message |
| Roadmap phase | "No milestones yet." | Text: "Phases in an imported plan become milestones." plus an "Open roadmap" button | The core read's API error message |
| Versions | "No releases or tags yet." | none | The versions endpoint's API error message |
| CI and Versions, no bound repo | "No repo is bound to this project." | One "Bind a repo" button (`/settings/integrations`) replacing both panels | not applicable |

Error panels show the reason in plain words and a Retry action, per States. Retry refetches only that panel. When the GitHub App lacks `checks: read`, every PR shows "CI unavailable — permission", the server does not retry per PR, and the other panels are unaffected.

## Elevation & Depth

| Level | Treatment | Use |
|---|---|---|
| 0 — canvas | `{colors.canvas}`, no border | App background, sidebar |
| 1 — panel | `{colors.surface-1}` + 1px `{colors.lining}` | Cards, panels, inputs |
| 2 — raised | `{colors.surface-2}` + 1px `{colors.lining}` | Palette, popovers, menus, hover |
| 3 — inset | `{colors.surface-3}` + 1px `{colors.lining-faint}` | Code blocks, nested regions |
| 4 — floating | `{colors.surface-2}` + `{shadows.overlay}` | Command palette, dialogs, toasts |
| — attention | any level + 1px `{colors.lining-bright}` | Blocked/error/conflict state overlaying the level |

**Shadows are rationed.** Cards and panels carry zero drop shadow — the lining does the work. Only floating UI (palette, menus, dialogs, toasts) gets `{shadows.overlay}`. On the light theme, `{shadows.light-overlay}`.

### Decorative Depth
- None. No atmospheric gradients, no spotlight cards, no glows behind heroes.
- The only "light" in the system is the lining — and it is reserved for function (resting edge vs lit edge).
- Focus ring is depth: `box-shadow: 0 0 0 2px {colors.canvas}, 0 0 0 4px {colors.accent}` — a 2px azure ring offset by a canvas-colored gap, visible on every surface.

## Shapes

### Border Radius Scale

| Token | Value | Use |
|---|---|---|
| `{rounded.xs}` | 4px | ID chips, keycaps, micro badges, row corners |
| `{rounded.sm}` | 6px | Buttons, inputs, palette rows, menu items |
| `{rounded.md}` | 8px | Cards, panels, toasts — the default container radius |
| `{rounded.lg}` | 10px | Large panels, board columns |
| `{rounded.xl}` | 14px | Command palette, dialogs, sheet overlays |
| `{rounded.pill}`/`{rounded.full}` | 9999px | Status pills, avatars, filter chips |

Radius is quiet: 8px is the answer to "what radius," and the range never exceeds 14px. No pill-round buttons; pills are for status and chips only.

### The Glint (sparkle glyph spec)
The agent-provenance mark is a **four-point concave star**: 8 vertices — 4 outer tips on the axes, 4 inner waist points on the diagonals — connected by straight segments. No curves (crisp at small sizes), no animation, ever.

- **Sizes:** 12px (inline with caption/mono — comments feed, row metadata), 16px (default — issue rows, PR cards, avatar badge), 20px (emphasis — agent-attribution headers). Never larger than 20px in product UI; never smaller than 12px.
- **Color:** `{colors.glint}` (azure) when the glint is the only accent on the element; `{colors.glint-silver}` (`{colors.lining-bright}`) when it sits inside an already-attention-lit surface so azure stays scarce.
- **Geometry (at 16px box):** outer radius 8, waist radius ~2.5 on the 45° diagonals — e.g. `M8 0 L9.8 6.2 L16 8 L9.8 9.8 L8 16 L6.2 9.8 L0 8 L6.2 6.2 Z`. Scale proportionally for 12/20.
- **Placement:** preceding the actor name or attached to the avatar's bottom-right corner as a 12px badge on a `surface-2` disc. One glint per provenance fact — not one per line item.

## Motion

Binds R9, KTD2. Motion communicates cause: a selection moved, a menu opened, a pane arrived. It never celebrates and never decorates. The values are generated from `packages/silver-lining/src/motion.ts` to CSS (`--sl-duration-*`, `--sl-ease-standard`), JSON, TypeScript and Swift (`SilverLiningMotion`). A test pins this table to those values.

| Token | Value | Use |
|---|---|---|
| `{motion.duration-fast}` | 120ms | Hover and press colour, focus, lining brightening |
| `{motion.duration-base}` | 150ms | Row selection, expand and collapse, menus, popovers, the command palette |
| `{motion.duration-slow}` | 180ms | Drawers, the Follow detail sheet, toasts, progress bar fill |
| `{motion.ease-standard}` | `cubic-bezier(0.2, 0, 0, 1)` | The only easing, for every token |
| `{motion.pulse}` | 1600ms | Period of the opacity-only pulse (the one exempt animation) |
| `{motion.reduced}` | 0ms | Reduced motion |

Rules:
- **State changes only.** Animate in response to a user action or a data change: hover, press, selection, a menu or drawer opening, a new row arriving.
- **Nothing animates on mount.** The one exception is the opacity-only skeleton pulse. A live indicator renders static on mount and starts its opacity pulse only when its run changes state after the screen is open.
- **Properties.** Colour, background, border colour and opacity. Overlays and drawers may also translate by at most 8px (the command palette uses 4px). No scale, no rotation, no blur.
- **No springs, no bounce, no overshoot, no stagger.** The easing has no control point outside 0 to 1. Web has one easing. iOS uses `timingCurve(0.2, 0, 0, 1)` with the generated durations, and `SourceLintTests` rejects `.spring(`, `bounce:`, `.bouncy`, `.snappy`, `.smooth` and `dampingFraction` in every app file, `Motion.swift` included.
- **Tokens only.** Views name a token (`duration-(--duration-base) ease-standard` on web, `MotionToken` on iOS). A raw duration, a raw curve or the Tailwind `ease-out` is a violation.
- **The glint is static.** No shimmer, no twinkle, no scale. On iOS it may carry the live opacity pulse while an agent works, and the user can switch that off. `lining-bright` snaps or fades once and never pulses.
- **Reduced motion is mandatory.** `prefers-reduced-motion` and the iOS Reduce Motion setting (and the app's own switch) turn every duration to 0ms on web and to a short fade on iOS, stop the pulse and render skeletons static. If removing motion hides a state, the state was not encoded in colour, type or lining first.
- **Arrivals are state changes.** A new row, a toast and a chip appearing after a data change may fade in. Initial page content never does.
- **Loading is a skeleton.** No spinner anywhere. Optimistic UI on mutations; roll back with the standard error pattern.

## Voice & Copy

Terse, technical, declarative. The UI is written by an engineer for an operator.

- **No exclamation points.** Exception: none in product UI — a genuine alert still gets a red dot, not a bang.
- **Sentence case** on buttons, headings, menu items. Uppercase only for `micro` overline labels.
- **Specific verb labels:** "Triage to backlog", "Re-run agent", "Re-authenticate" — never "Submit" or "OK".
- **Errors follow the three-line contract:** what broke (one sentence, human) → why (most-likely cause, plain English) → what to do (a button label or a `Cmd+K` action). Example: `Agent run failed. The GitHub token expired.` → `[Reconnect GitHub]`.
- **Timestamps:** relative under 7 days (`2h ago`, `yesterday`), then `MMM d`. Never raw ISO in UI.
- **Brevity in lists:** notes truncate at ~140 chars with expand affordance; URLs render domain + last segment; counts format `1.2k`.
- **Empty states are three parts:** what you'll see here → why it's empty (system healthy / hasn't run / no data) → what to do next (button or shortcut).
- **Agent provenance in copy:** agent-authored content names the agent — `ornith filed this issue` — the glint glyph precedes the name; the words carry the fact, the glyph carries the mark.

## Imagery

- **The product is the imagery.** Docs, README, and marketing surfaces show real product UI — the board, the inbox, an agent-run trace — framed in `card-panel` chrome on `{colors.canvas}`.
- **Empty-state illustration:** a single piece of linework — four tally strokes in `{colors.lining}` with one `{colors.lining-bright}` strike — never characters, never stock art.
- **No photography, no textures, no gradient meshes.** The palette is flat dark + metal + one azure.
- **One exception: the public landing hero.** The logged-out `/` page may show one three.js scene of the brand mark itself (four tally strokes, one azure strike) as lit boxes with slow drift and pointer lean. It uses only token colors read from CSS variables at runtime (`--color-ink`, `--color-accent`), never loads inside the app, is fetched after first paint, never starts under `prefers-reduced-motion`, and always has the static mark as its fallback. It is not a license for other 3D, textures or decoration.
- **Avatars:** 20/24/32px circles (`{rounded.full}`). Agent avatars carry the 12px glint badge; human avatars never do — provenance is visual from across the room.

## Components

The Control Kit section is the implementation contract. The entries below define each component's anatomy and states, and the kit is the only place they are built. A screen never restyles one.


### Buttons
- **`button-primary`** — azure CTA. `{colors.accent}` fill, `{colors.on-accent}` near-black label (azure fails 4.5:1 against white text; near-black reads ~6.9:1). 32px height, `{rounded.sm}`, padding 6px 12px. One per view region.
- **`button-primary-hover` / `-pressed`** — `accent-hover` / `accent-pressed` fills.
- **`button-secondary`** — transparent + 1px `{colors.lining}`; the default action in lists and cards.
- **`button-ghost`** — borderless, `ink-subtle` text; toolbar/inline actions only.
- Destructive actions are `button-secondary` styled with `status-urgent` text — never a solid red fill except inside a confirmed dialog.

### Rows & Lists
- **`issue-row`** — the atom of the app. 36px, transparent on canvas, 1px `{colors.lining-faint}` bottom rule. Contents left→right: status dot (6px, status color), `badge-id` (mono `DOC-1234`), title in `body` (truncate), glint (12px, only if agent-touched), right-cluster metadata in `caption` `ink-subtle` (assignee avatar, priority glyph, relative time).
- **`issue-row-hover`** — `{colors.surface-1}` wash + shows inline actions (assign, snooze) at right. Transition at `duration-fast`.
- **`issue-row-selected`** — `{colors.accent-soft}` wash + `body-strong` title. Multi-select states use the same wash.
- **`issue-row-blocked`** — bottom rule upgrades to `{colors.lining-bright}` and the row carries the urgent status pill. The lining IS the alert frame — no red background fill on rows.

### Cards & Panels
- **`card-panel`** — `surface-1` + 1px `{colors.lining}` + `{rounded.md}` + 16px padding. The universal container.
- **`card-panel-attention`** — identical chrome, border swaps to `{colors.lining-bright}`. Used for blocked cards on the board, failed agent-run cards, conflict notices. Always contains a status pill and an action button.

### Status & Badges
- **`status-pill`** — 20px pill: `*-soft` background + status-color dot (5px) + `micro` label in the status color. Four variants only (urgent/attention/healthy/neutral).
- **`badge-id`** — mono ID chip: `surface-2`, `lining-faint` border, `mono-sm` `ink-subtle` text (`DOC-1234`). Clickable = copies ID; hover reveals `ink-muted`.

### Inputs
- **`text-input`** — `surface-1`, 1px `{colors.lining}`, 32px, `body` text.
- **`text-input-focused`** — same surface; border brightens to `{colors.lining-strong}` + the azure focus ring (`0 0 0 2px canvas, 0 0 0 4px accent`). Focus is lining + ring, never just color.
- Validation: inline, on blur — error text in `status-urgent` `caption` under the field; the input's lining also lifts to `lining-bright`.

### Overlays
- **`command-palette`** — `surface-2` + `{colors.lining-strong}` + `{shadows.overlay}` + `{rounded.xl}`, 640px, entrance `translateY(4px)+opacity` at `duration-base` `ease-standard`. Contents in order: recent items → navigation (`g` chords mirrored as commands) → actions on selection → fuzzy search → help. Row height 40px; active row = `surface-3`.
- **`keycap`** — kbd hint glyph: `surface-2`, `lining-faint` border, `mono-sm`. `⌘K` lives at the right of the sidebar search field, always visible.

### Provenance
- **`sparkle-glint`** — the four-point star per the Shapes spec. Rendered inline-block, baseline-aligned to text, `aria-hidden="true"` with the provenance fact carried in text (`filed by ornith`) — the glyph is a mark, not the message.

### Empty & Error
- **`empty-state`** — centered in the list/panel: linework tally strokes (lining stroke), `headline` "what you'll see here", `body` `ink-subtle` "why it's empty", then the action (`button-secondary` or keycap-hinted shortcut).
- **`error-panel`** — `card-panel` chrome with `{colors.lining-bright}` border, `status-urgent` dot + `body-strong` "what broke", `body` `ink-muted` "why", right-aligned `button-secondary` action ("Retry", "Re-authenticate"). In panels; `role="alert"`.

## Control Kit

Binds R11, R12, R13, R14. The kit is the only place a control is built. Web: `@tallyline/silver-lining/react`. iOS: `TallylineDesign/Kit`. Screens import kit parts and write no raw `<button>`, `<input>`, `<select>`, `<textarea>` or system button style. Every web kit control root carries `data-sl-control="<name>"`, which the rendered gate reads. Icons come from `components/app/icons.ts` only, and only where they carry function.

### Buttons

| Variant | Fill | Label | Border | Use |
|---|---|---|---|---|
| `primary` | `accent` | `on-accent` | none | The one main action per view region |
| `secondary` | transparent | `ink` | 1px `lining` | Default action in lists, panels and toolbars |
| `ghost` | transparent | `ink-subtle` | none | Inline and toolbar actions |
| `danger` | transparent | `status-urgent` | 1px `lining` | Destructive actions. Inside a confirmation dialog only, it renders solid `status-urgent` with `on-accent` |

| Size | Pointer height | Padding | Type |
|---|---|---|---|
| `sm` | 28 px | 4px 10px | `button` |
| `md` | 32 px | 6px 12px | `button` |

Touch layouts keep the visual height and extend the hit region to 44 pt (see States).

| State | Treatment |
|---|---|
| default | Per variant |
| hover | `primary` to `accent-hover`; `secondary` and `danger` border to `lining-strong`; `ghost` label to `ink`, background `surface-1`. Transition `duration-fast` |
| active (pressed) | `primary` to `accent-pressed`; others background `surface-2` |
| focus-visible | 2px `accent` outline, 2px offset, on every variant. Never removed |
| disabled | `ink-disabled` label, `lining-faint` border, no hover, `aria-disabled`, not focusable by pointer |
| loading | Width and height unchanged, label replaced by its progress form ("Saving…"), `aria-busy="true"`, input ignored, label runs the opacity pulse. No spinner |

Anatomy: optional leading icon (16 px), label, optional trailing keycap hint. A button has a text label or an `aria-label`. Only one `primary` per view region.

### Icon button

Square, 32 px (`md`) or 28 px (`sm`), same states as `ghost`. It requires an accessible name and shows it, with its shortcut, in a tooltip on hover and keyboard focus. Touch hit region is 44 pt.

### Text input, textarea and select

| Control | Anatomy |
|---|---|
| Text input | 32 px (28 px `sm`), `surface-1`, 1px `lining`, `rounded.sm`, `body` text, 10px horizontal padding. Label above in `caption`, helper or error below in `caption` |
| Textarea | Same chrome, 3 rows minimum, vertical resize only, same label and helper rules |
| Select | The platform select with the input chrome and a chevron. Native control inside the kit only. Options use the platform picker |

States: default, hover (border `lining-strong`), focus-visible (border `lining-strong` plus the 2px accent ring), disabled (`ink-disabled`, `lining-faint`), invalid (border `lining-bright`, `status-urgent` message under the field, `aria-invalid`), read-only (no border change, text selectable). Validation runs on blur. Labels are never placeholders.

### Checkbox

16 px box, `rounded.xs`, 1px `lining-strong` (`light-lining-bright` on light), because a control boundary needs 3:1 and `lining` is 2.01:1; checked fills `accent` with an `on-accent` mark; indeterminate shows a bar. Label is required and part of the hit region. States as for buttons. Space toggles.

### Menu

A popover (`surface-2`, 1px `lining-strong`, `shadows.overlay`, `rounded.md`) opened from a button or `.`. Items are 32 px on pointer layouts, `ink-muted`, hover and active `surface-3`. Arrow keys move, typeahead jumps, `Enter` chooses, `Esc` closes and returns focus to the trigger. Destructive items use `status-urgent` text. Opens with an opacity fade at `duration-base`. At most one menu is open.

### Row and table

| Part | Contract |
|---|---|
| Row | 36 px default (`row-compact` 32, `row-comfortable` 40), transparent, 1px `lining-faint` bottom rule, 12px horizontal padding. Hover `surface-1`; selected `accent-soft` with `body-strong` |
| Table | Sticky header row, 32 px, `micro` labels in `ink-subtle`. Fixed column widths. Numeric and time columns are right-aligned in mono with `tabular-nums`. Long cells truncate and carry a `title`. Rows follow the Row contract. No zebra, no gaps between rows, no cell borders |
| Sort and selection | `aria-sort` on the sorted header. Selected rows use the Row selected state |

A pointer-layout row never exceeds 40 px. A table never scrolls the page horizontally.

### Hairline section

A heading (`body-strong`, optional count in mono, optional trailing action) over a 1px `lining-faint` top rule, then content. It replaces cards for grouping. It has no background, no shadow and no radius. Sections do not nest more than one level.

### Status badge

20 px, `status-*-soft` fill, 5 px status dot, `micro` label in the status colour, `rounded.pill`. Text label always present. Four colours plus neutral, per the Follow status table.

### SwiftUI kit

| Web control | SwiftUI |
|---|---|
| Buttons | `ButtonStyle`s `TLPrimaryButtonStyle`, `TLSecondaryButtonStyle`, `TLGhostButtonStyle`, `TLDangerButtonStyle`, with `sm` and `md` sizes, pressed, disabled and loading states |
| Icon button | `TLIconButton` with a required accessibility label |
| Text input, textarea | `TLField` (single and multi-line) |
| Select, checkbox, menu | `TLPicker` and `TLToggleStyle`; `TLMenu` wraps `Menu`. Native `Picker`, `Toggle` and `Menu` appear only through these |
| Row, section | `TLRow` and `TLSection`: hairline-ruled rows in a kit `ScrollView` page |
| Skeleton, empty, error | `TLSkeleton`, `TLEmptyState`, `TLErrorState` |

No `Button` uses a system button style outside the kit. Kit styles read colours from `Theme` and type from the iOS mapping.

## States

Binds R15, R16, R17, R18, R20. Every async view ships loading, empty and error. Every control ships its states.

### Skeleton

- It renders the final layout: same row count, same column widths, same heights. Content swaps in without shifting.
- Blocks are `surface-2` with `rounded.xs`. They animate only with the opacity pulse (`{motion.pulse}`). Under reduced motion they are static.
- The region carries `aria-busy="true"`. A centred spinner is never a loading state. After about four seconds a skeleton gains one muted line ("Still loading. The server is slow to answer.") and a Retry action.

### Empty

Centred in the region. `headline` for what belongs here, `body` in `ink-subtle` for why it is empty, then one action (button or keycap hint). Four flavours stay distinct: first-run, filtered-empty (with a one-click clear), permission-empty, and error-empty (which is an error, never "nothing here"). Panels that sit inside a list use the compact form: one `body` line and the action, without the headline.

### Error

- The state shows the failure reason in plain words and a Retry action. No bare codes.
- It uses `error-panel` chrome for a region (`lining-bright` edge, `status-urgent` dot, `role="alert"`) and an inline line for a field.
- It is scoped to the failing region. The shell stays navigable. A refetch failure over existing rows is a stale banner, not a replacement.
- It persists until resolved or dismissed. It never auto-dismisses.
- Every route carries an `error.tsx` boundary. A route without one fails review.

### Focus

Every interactive control shows the 2px `accent` focus ring at 2px offset on `:focus-visible`. Inputs also lift the border to `lining-strong`. No control sets `outline: none` without this replacement.

### Touch hit region (R20)

- On touch layouts every interactive control has a hit region of at least 44 x 44 pt. Touch layouts are iOS, and web at 480 px wide or less or with `pointer: coarse`.
- The visual size may stay smaller: a 32 px button keeps its look and gains invisible padding (`contentShape` on iOS, an inset pseudo-element on web).
- Hit regions of neighbours do not overlap. If two controls sit closer than 44 pt, one moves into a menu.
- Rows on touch layouts are at least 44 pt tall. Density there comes from type and spacing, not from smaller targets.
- On pointer layouts, rows are 32 to 40 px and controls are at least 24 px.

### Data and layout

- Tables, timestamps, counts and durations use `tabular-nums` and the mono face.
- The page never scrolls horizontally on desktop. The one permitted horizontal scroller is the board's column track, contained inside its own region.
- Surfaces are flat. No card sits inside a card. Shadows appear only on overlays.

## Do's and Don'ts

### Do
- Put a 1px `{colors.lining}` hairline on every card, panel, and bordered input — the lining is the system.
- Reach for `lining-bright` + status + action as the single attention pattern. It replaces red-tinted backgrounds.
- Keep azure scarce: primary action, link, focus, glint. If a screen has more than three azure elements, remove some.
- Default rows to `{density.row}` 36px and body to `{typography.body}` 13px.
- Render every agent-touched artifact with one glint + named attribution in text.
- Mark issue IDs, SHAs, branches in `{typography.mono}`.
- Keep every transition between 120 and 180ms on `ease-standard`, and only for state changes.

### Don't
- Don't use azure (or any blue) as a status color. Red/amber/green/neutral only.
- Don't add a fifth status color or a sixth surface step.
- Don't animate or decorate the glint — no shimmer, no twinkle, no celebratory confetti states. The only motion it may carry is the live opacity pulse.
- Don't use springs, bounce, stagger or animation on mount. Don't use the Tailwind `ease-out`.
- Don't put a spinner anywhere. Loading is a skeleton.
- Don't use blue for a status. In review and in progress are attention, not azure.
- Don't use `lining-bright` decoratively. If nothing is wrong, nothing is lit.
- Don't nest cards on cards — one level of elevation; use `surface-3` insets or `lining-faint` rules inside.
- Don't ship 56px+ rows, 16px body text in lists, or marketing-page whitespace.
- Don't toast-and-dismiss critical errors — failures are `error-panel` with a persistent action.
- Don't let the glint mark humans or appear where no agent acted. It is provenance, not decoration.

## Accessibility

- **Contrast floor:** 4.5:1 for body text, 3:1 for large/UI text and meaningful graphics (status dots count as meaningful — pair with labels anyway).
- **Status is never color-only:** dot + label, or icon + label, in every status surface.
- **Focus:** visible on every interactive element — `focus-visible` renders the azure double ring (`2px canvas` gap + `2px accent`); no outline:none without the replacement.
- **Keyboard:** `Cmd+K`/`Ctrl+K` palette (mandatory), `j`/`k` list movement, `Enter` open, `e` edit, `Cmd+Enter` submit, `Esc` close, `g`+letter go-to, `?` shortcut sheet. Every interactive element reachable by keyboard — no `tabindex > 0`.
- **Announcements:** errors and agent-completion events use `role="alert"`/`aria-live="polite"` respectively.
- **Motion:** `prefers-reduced-motion` zeroes all transitions (token `{motion.reduced}`).
- **Follow:** a newly pinned run is announced through a polite live region. Status always has a text label.
- **Hit targets:** on pointer layouts rows are 32–40px and controls are ≥24px. On touch layouts every interactive control has a ≥44pt hit region (States).

## Responsive Behavior

### Breakpoints

| Name | Width | Key Changes |
|---|---|---|
| wide | ≥1440px | Sidebar + list + docked detail pane |
| desktop | 1280px | Same; detail pane narrows to 560px |
| laptop | 1024px | Sidebar collapses to icon rail (56px) |
| tablet | 768px | List full-width; detail becomes push-over sheet |
| mobile | ≤480px | Single column; detail is a full-screen route; rows reach 44px tall and controls get 44px hit regions |

### Touch Targets
- Every interactive control has a hit region of at least `{density.touch-hit-min}` 44pt. Rows are at least 44pt tall on touch. The visual size of a control may stay smaller than its hit region.
- Hover-only affordances (inline row actions) get persistent overflow menus on touch.

### Collapsing Strategy
- **Sidebar:** 232px → icon rail at 1024px → hidden behind a top-left menu on mobile; `Cmd+K` remains the primary navigation on every size.
- **Detail pane:** docked right → push-over sheet at tablet → routed page at mobile. `Esc` always returns to the list with selection preserved.
- **Board:** columns scroll horizontally under 768px rather than crushing below 260px.
- **Density holds:** rows never exceed 40px or drop below 32px; padding never inflates on large screens — extra space goes to the list, not to chrome.

## iOS Mapping

Binds R7, R10, R12, R14, KTD11. The iOS app consumes the same generated tokens as the web. Nothing on iOS invents a colour, a duration or a type size.

### Tokens to SwiftUI

| Token family | Source | SwiftUI |
|---|---|---|
| Colour | `SilverLiningTokens` (generated) | `Theme.*`, selected by `SilverLiningAppearance` for dark, light and high-contrast. No `Color(red:)`, `Color.red`, hex literals or `.foregroundColor(` |
| Spacing, radius | `{spacing.*}`, `{rounded.*}` | Constants in `Theme`; values equal the web tokens |
| Type | `{typography.*}` | `Font.custom(_:size:relativeTo:)` through one helper in `TallylineDesign` |
| Motion | `SilverLiningMotion` | `MotionToken` and `Motion` in `Motion.swift` |
| Status | The four status tokens plus neutral | `Theme.urgent`, `.attention`, `.healthy`, `.neutral`, always with a text label |

### Fonts

- UI face: Atkinson Hyperlegible Next. Data face: Commit Mono. Both are OFL, bundled in the app and widget resources and registered with `UIAppFonts`. Inter, Roboto and system SF are not used for text. SF Symbols stay for glyphs.
- Views never write `Font.custom` directly. The type helper resolves a token to a face and a size, and `relativeTo:` binds it to a text style so Dynamic Type scales it.
- If a bundled face fails to load, the helper falls back to the system face and logs once. A core test asserts both families resolve.

### Type scale and Dynamic Type

| Token | Face | Size at default | Scales relative to |
|---|---|---|---|
| `display` | UI, 600 | 24 | `.title2` |
| `headline` | UI, 600 | 17 | `.headline` |
| `title` | UI, 500 | 15 | `.subheadline` |
| `body-lg`, `body`, `body-strong`, `button` | UI, 400 or 500 | 15 | `.body` |
| `caption` | UI, 400 | 12 | `.caption` |
| `micro` | UI, 500 | 11 | `.caption2` |
| `mono` | Commit Mono, 400 | 13 | `.footnote` |
| `mono-sm` | Commit Mono, 400 | 12 | `.caption` |

Body is 15 pt on iOS, two points above the web's 13 px, because the phone is held at reading distance with a 44 pt target. All other tokens keep their web size.

- Every text element scales with Dynamic Type. No fixed-size text.
- Layouts hold at the largest accessibility size. Row heights are minimums, never fixed. Titles wrap (`lineLimit(nil)`) instead of truncating at accessibility sizes. Horizontal metadata clusters switch to a vertical stack with `ViewThatFits`.
- Numbers use `.monospacedDigit()` or the mono face.
- Status is a label plus a glyph. It never relies on tint.

### Touch and layout

- Minimum hit region is 44 x 44 pt (States). Rows are at least 44 pt tall.
- Audited list and settings screens are kit `ScrollView` pages of `TLRow` and `TLSection` hairline rows, not `Form` or `List`: the iOS 27 Dynamic Type audit flags plain system text on `Form` and `List` screens. `List` remains where selection or swipe semantics are needed (the Issues list and iPad selection lists). No per-row cards, materials or shadows. Native glass belongs to system chrome in `Shell/` only.
- Follow uses `NavigationSplitView` on regular width and a `NavigationStack` with pushed routes on compact width. The selection is a route value equal to the web `sel` value.
- iOS v1 deviations, settled in the plan's U11: detail is pushed on iPad too (a regular-width split view is follow-up work), and the Needs input action reads "Open", because answering from the phone is not built yet. The run detail says so and points to the web.
- Empty and error use `TLEmptyState` and `TLErrorState`. Loading uses `TLSkeleton` over the real row layout.

### Fixture mode and UI audit

The debug launch argument `-TallylineFixtureMode` serves bundled fixture JSON and a signed-in session with no server. UI tests open every primary screen in it, run `performAccessibilityAudit` and attach screenshots. Contrast is excluded from that audit because `ContrastTests` covers it at the token level.

## Enforcement Map

Binds R22 to R27. Each rule has one gate. "Active" gates run in CI at zero tolerance. The web gates are all Active: `apps/web/lint-design-allowlist.json` and `tools/e2e/design-gate-baseline.json` are deleted, any lint violation or design-gate probe violation fails, and the `(design)` mock route group is gone (the PNGs in `docs/design/v1/mocks/` remain as the historical record). The iOS gates are Active too: `SourceLintTests` has no baselines and `DesignGateTests` has no exception lists, so any offender or audit issue fails. Two system controls the app does not draw are carved out in the audit and nowhere else: clipped text reported on the iOS 26 system search field element (the audit waives only `textClipped` on an element of type `searchField`, on any gated screen and not only Search; every other issue on that element or screen still fails), and the system keyboard frame. A false positive is fixed in the rule, never allowlisted.

The nine frontend-craft rules (owner rules of 2026-11-29, `_LUKE/frontend-craft/SKILL.md` in the luke-agents repo) are external authority. This document binds them by number and does not copy their text. Where this document and those rules disagree on a number, the stricter one wins.

| Rule | Craft rule | Gate | Status |
|---|---|---|---|
| Raw colours outside tokens; Tailwind palette classes | 3 | `pnpm lint:design` | Active |
| Off-scale font sizes | 6 | `pnpm lint:design` | Active |
| Contrast floors, every text and surface pair, every theme | 8 | `pnpm test:contrast` | Active |
| Token drift across CSS, JSON, TS and Swift, including motion | 3, 5 | `pnpm test:token-parity`; `design-md.test.ts` pins this file to the generator | Active |
| Motion tokens: 120 to 180 ms, one easing, no overshoot | 5 | `generator.test.ts` and `design-md.test.ts` | Active |
| iOS: no springs or bounce, no raw curves, no custom glass, no system colours | 1, 3, 5 | `SourceLintTests` | Active |
| Nested cards; shadows outside overlays | 1 | `silver-lining` ESLint rules, AST on known components and class lists, and the `lint-design.ts` CSS scan | Active |
| Gradients and `backdrop-filter` in content | 3 | `silver-lining` ESLint rule and the `lint-design.ts` CSS scan | Active |
| Inter or Roboto | 6 | `silver-lining` ESLint rule and CSS scan; iOS `Font.custom` only in `TLFont` (`SourceLintTests`) | Active |
| Missing `tabular-nums` on numeric columns | 2 | ESLint rule: the kit `Table` or `tabular-nums` around `RelativeTime` and the number and date formatters | Active |
| Async view missing loading, empty or error | 2 | ESLint rule on data-loading components in `apps/web/components` (the component renders its own `EmptyState`), plus the state matrix in the design gate | Active |
| Interactive control without `focus-visible` | 8 | ESLint rule (outline or ring removed without a replacement, `focus:` instead of `focus-visible:`, click handlers on unfocusable elements), plus axe in the design gate | Active |
| Off-budget motion (raw duration, raw curve, `ease-out`; the CSS scan reads durations and easings declared inside keyframe steps too) | 5 | ESLint rule and `lint-design.ts` CSS scan | Active |
| Raw `<button>`, `<input>`, `<select>`, `<textarea>` outside the kit | 8 | ESLint rule (web); iOS source lint for system button styles, system picker, toggle and menu styles, and spacing literals | Active |
| Overflow, clipped text without a title, token fonts not loaded, controls outside `data-sl-control`, pointer rows taller than 40 px, axe violations | 2, 7, 8, 9 | `pnpm test:design-gate`: 1440x900 and 390x844, dark and light | Active |
| Follow panel state matrix: loading, empty, error forced per panel; no centred spinner, no blank container | 2, 9 | `pnpm test:design-gate` using `page.route` on the BFF follow routes. Runs against the `data-follow-panel` panels U8 built | Active |
| iOS: clipped text, Dynamic Type, hit regions, element descriptions on every primary screen | 8, 9 | `DesignGateTests` and `ScreensAuditTests` (`performAccessibilityAudit`) in `.github/workflows/ios.yml`, all UI tests | Active |

Review-only rules, judged by a person in code review and from the PR screenshots:
- The four-neutral-surface-step budget per screen (craft rule 3).
- Decorative icons beside headings and nav labels (craft rule 4).
- Chart styling: custom tooltips, minimal gridlines, direct labels, token series colours (craft rule 4).
- Glint sparsity and attribution copy; voice and copy rules.
- Information Architecture fidelity: that a new route lands in the right sidebar section.

Every UI pull request carries the nine-item checklist from the craft skill, ticked honestly, with screenshots at 1440x900 and 390x844.

## Iteration Guide

1. Reference tokens by name (`{colors.lining-bright}`, `{density.row}`) — never paraphrase values into prose.
2. New component variants are new frontmatter entries (`-hover`, `-active`, `-attention`), not prose footnotes.
3. Before adding a token, ask whether the surface ladder + lining scale + 4-status system already expresses it. The system's strength is restraint.
4. An attention state is always three things: `lining-bright` edge + status color + recommended action. Ship all three or none.
5. If a screen needs more than one `button-primary`, the hierarchy is wrong — demote the rest to `button-secondary`/`button-ghost`.
6. Agent-authored surfaces get one glint at the attribution point, not a sparkle pattern.
7. Check every change against `{motion.reduced}` — if removing motion breaks comprehension, the state wasn't encoded in color/type/lining first.

## Known Gaps

Gaps that v1 closes are removed. These remain.

- Light-theme status *dot* colors reuse the pinned 500-values; contrast on `#f6f3ee` (~3.4:1 for red) passes the 3:1 graphic floor but labels should use the `light-status-*-ink` set for text.
- Board-view (Kanban) card anatomy inherits the hairline row contract; column virtualization and drag states are not yet specified.
- Chart and dataviz palette for analytics views derives from status hues and neutral steps, never new chromatic colours. Chart styling is review-only (Enforcement Map).
- Notification and email templates follow the light token set but are not componentized here.
- `lining-bright` on the light theme (`#332c23`) is darker-not-brighter; the semantic is "highest-contrast silver," and prose should describe it as *lit* regardless of direction.
- Existing screens still use azure for in-review and in-progress state (web `STATE_PILL` and `STATE_DOT`, iOS `StateGlyph`). Status is attention, per the Follow status table. The screen migrations (U9, U12) fix this.

## Component Signatures

The seven load-bearing components — the minimum vocabulary an agent needs to ship a screen that looks like tallyline.

| Component | Signature |
|---|---|
| **Row** (`issue-row`) | 36px height · transparent on canvas · 1px `lining-faint` bottom rule · status dot → `badge-id` → truncated `body` title → optional 12px glint → `caption` metadata cluster right. Hover: `surface-1` + inline actions. Selected: `accent-soft` wash. Blocked: `lining-bright` rule + urgent pill. |
| **Card** (`card-panel`) | `surface-1` · 1px `lining` border · `rounded-md` 8px · 16px padding · zero shadow. Title in `title`, meta in `caption` `ink-subtle`. Attention variant swaps the border to `lining-bright` and adds pill + action. |
| **Status pill** (`status-pill`) | 20px pill · `status-*-soft` fill · 5px status dot · `micro` label in the status color · `rounded.pill`. Four statuses only; blue never appears. |
| **Command palette** (`command-palette`) | `surface-2` · `lining-strong` border · `shadows.overlay` · `rounded.xl` 14px · 640px · 40px rows (`surface-3` active) · `⌘K` trigger · entrance 150ms `ease-standard` · recent → navigate → actions → search → help ordering. |
| **Sparkle glint** (`sparkle-glint`) | 4-point concave star, straight segments · 12/16/20px · `glint` azure (or `glint-silver` inside lit surfaces) · static, `aria-hidden` · means exactly "an agent touched this" · sparse by rule. |
| **Empty state** (`empty-state`) | Linework tally strokes (`lining` stroke, one `lining-bright` strike) · `headline` what's here · `body` `ink-subtle` why empty · `button-secondary` or keycap action. Centered, 48px vertical padding. |
| **Error state** (`error-panel`) | `card-panel` chrome + `lining-bright` border · urgent dot + `body-strong` what broke · `body` `ink-muted` why · `button-secondary` recommended action right-aligned · `role="alert"` · persists until dismissed or resolved — never auto-dismisses. |

---

## Direction Record (program pass, 2026-10-10)

This section records the direction, the reference lock, the decision ledger and a measured
contrast audit. It adds to the tokens above and changes none of them.

**Direction name: Silver Lining Console.** A dense, dark, keyboard-first operator console. Flat
near-black surfaces, one metallic hairline on every container that brightens only where the system
needs attention, one azure accent, and one four-point star that means "an agent touched this".

**Research method note.** The Refero MCP was not available in this session, so there were no live
style or screen pulls. The references below are products documented in
`docs/research/2026-10-10-landscape.md` and the product's own screenshots (`docs/assets/`), checked
against the bundled craft guidance. Treat the ledger as evidence-light on visual taste and re-run it
with Refero styles before any marketing site work.

### Reference lock

```text
Primary direction: this file's existing system (Silver Lining Console), unchanged.
Preserve: near-black canvas #090909; 1px lining on every container; azure only on actions,
  links, focus and the glint; 4-color status with shape + label; 13px body at 36px rows.
Borrow only: (1) Linear's use of an inbox with explicit accept/decline verbs for triage copy
  (behaviour, not visuals); (2) Epiq's terminal-first, event-log-as-truth feel for the CLI/TUI
  output style (monospace IDs, no colour decoration).
Role rules: azure = action/focus/provenance only, never status. Status colours never decorate.
  Glint never animates and never appears for human-authored work. Silver lining brightens only
  with a recommended action beside it.
Media strategy: the product is the imagery. Real screenshots of the running app in a card-panel
  frame; linework tally strokes for empty states; no photography, no illustration, no mesh gradients.
Reject: Linear's tokens and trade dress (plan R25), indigo/violet accents, glassmorphism and
  shadows for depth, gradient hero art, emoji status, rounded-everything.
Token commitments: see Colors and Typography above. Radius 8px cards, 14px overlays, pill status.
```

### Decision ledger

| Decision | Source | Role preserved | Why |
|---|---|---|---|
| Dark-first, light secondary | Existing DESIGN.md; plan R12 | Theme order | Operators live in the tool; the light theme is for docs and email |
| Hairline instead of shadow for depth | Existing DESIGN.md | `lining` family | Density: shadows cost pixels and read as SaaS chrome |
| One azure accent, never status | Existing DESIGN.md | CTA/focus/glint only | Keeps attention scarce; status stays red/amber/green/neutral |
| Glint = agent provenance, static | Existing DESIGN.md; code: `assigneeType` and event `actorType` | Provenance only | The product's differentiator (agents as actors) is visible from across the room |
| Status shapes (diamond, triangle, circle, hollow circle) | WCAG 1.4.1; `assets/brand/status-glyphs.svg` | Status only | Colour is never the only carrier; matters on the dense list where dots are 8px |
| Keycap hints in the footer bar and `g`+letter on nav rows | Product screenshots; `plans/...` R7 | Hint text only | Teaches the keyboard model where the pointer already is |
| Mono for IDs, 13px Inter for titles | Existing DESIGN.md | Type roles | IDs are copied into commits and branches |
| Input and control borders use `lining-strong` (dark) and `light-lining-bright` (light) | Contrast audit below | UI-component 3:1 | The default `lining` is 2.01:1 and fails for control boundaries |
| Hide empty board columns by default | Screenshot review; roadmap U10 | Layout | Six columns overflow at 1760 px; empty ones carry no information |
| No `prefers-color-scheme` dependence in docs assets | Logo construction | Brand | Separate light and dark files avoid wrong-theme renders on GitHub |

### Contrast audit (WCAG 2.x, recomputed 2026-12-29 from the generated Dispatch tokens above)

Thresholds: 4.5:1 text, 3:1 large text and UI components.

| Pair | Ratio | Verdict |
|---|---|---|
| `ink` on `canvas` | 15.81 | pass |
| `ink-muted` on `canvas` | 12.17 | pass |
| `ink-subtle` on `canvas` / on `surface-2` | 7.47 / 6.77 | pass |
| `ink-tertiary` on `canvas` | 6.58 | pass |
| `accent` on `canvas` / on `surface-2` | 6.99 / 6.34 | pass |
| `on-accent` on `accent` | 6.94 | pass |
| `status-urgent` on `canvas` / on `surface-1` | 6.65 / 6.39 | pass |
| `status-attention` on `canvas` | 9.32 | pass |
| `status-healthy` on `canvas` | 7.89 | pass |
| `status-neutral` on `canvas` | 7.89 | pass |
| `lining-bright` on `canvas` | 13.23 | pass |
| `lining-strong` on `canvas` | 4.58 | pass as control boundary |
| `lining` on `canvas` | 2.01 | decorative only; fails as a control boundary |
| light `ink` / `ink-muted` / `ink-subtle` on `light-canvas` | 15.98 / 11.42 / 7.07 | pass |
| light `accent` on white | 6.30 | pass |
| light status inks (urgent, attention, healthy, neutral) on `light-canvas` | 5.85 / 6.41 / 6.75 / 6.83 | pass |
| light `lining` / `lining-strong` on `light-canvas` | 2.01 / 4.28 | `lining` fails as a control boundary; `lining-strong` passes |
| light `lining-bright` on `light-canvas` | 12.44 | pass |

Findings to apply in code (not changed in this pass): control and input borders must use
`lining-strong` in dark and `light-lining-bright` in light; `lining` and `lining-faint` stay
decorative separators, which is allowed because the row text carries the structure.

### Icon and glyph style

- **Geometry:** straight segments and circles on a 16px grid, 1.5px strokes for outline glyphs,
  filled shapes for status and provenance. No curves except true circles and 4px corner radii.
- **Set (proposed):** glint (`assets/brand/glint.svg`), status glyphs (diamond urgent, triangle
  attention, circle healthy, hollow circle neutral; `assets/brand/status-glyphs.svg`), and a
  keycap for shortcuts. Navigation uses text labels with shortcut hints, not icons.
- **No** stock icon packs in chrome. Third-party logos (GitHub, Slack) appear only in integration
  settings, in monochrome.

### Motion rules (summary)

Specified in full under Motion: 120 ms hover, 150 ms selection and menus, 180 ms drawers, one easing,
colour and opacity properties (overlays may translate a few pixels), no springs, glint never
animated beyond the live pulse, `prefers-reduced-motion` zeroes everything. For the CLI and
TUI: no spinners that rewrite lines in non-TTY output, `--json` output has no ANSI.

### Surfaces

| Surface | Treatment |
|---|---|
| Web UI (`apps/web`) | The full system. Lists first, board second, palette everywhere |
| CLI (`tools/cli`) | Plain text; mono IDs, state words (not colours) first; colour only on TTY; exit codes 0-5 |
| MCP tool output | Compact JSON, no presentation; a name and key per entity, no row dumps |
| README and docs | Real screenshots in `card-panel` framing; lockup top; no hero art |
| Social card, favicon | `assets/brand/social-card.svg`, `icon.svg` (tally mark) |
| Emails and notifications | Light token set, status inks, glint as a 12px mark before agent names |
| Bar widget, plugin panel, TUI | None today. If added, reuse the status glyphs and mono IDs |

### What the screenshots show (honest gaps)

From `docs/assets/screenshot-issues.png` and `screenshot-palette.png`: rows hit the intended density
and the glint reads at 16px; priority text is coloured but unlabelled by shape; the palette is
uppercase mono for every entry, which hurts scanning against the sentence-case rule under Voice; the
"group by cycle" control at the top right is plain text with no affordance. These are inputs to
roadmap unit U10.

## Dispatch direction (2026-12-29)

Dispatch supersedes the Silver Lining surface palette while keeping its interaction rules.
The dark theme is warm graphite (`base` OKLCH 0.16 / 0.006 / 65) and the light theme is warm
chalk (0.965 / 0.012 / 80); `hc-dark` keeps the warm hue at 0.13 / 0.006 / 65. Surfaces stay
low-chroma so ink, status and signal azure remain the signal.

Interface changes: a taller editorial page header, fewer container borders, borderless cards
with a 2px left rail for cursor and attention, a four-step surface ladder for elevation,
and Atkinson Hyperlegible Next as the primary UI face. Keyboard model, routes and contrast
floors are unchanged. Historical sections below keep their original dates and values.
