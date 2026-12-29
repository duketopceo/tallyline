---
version: 2.0.0
name: tallyline-design-system
description: "An operator-first console for following agents, on web and iPhone. Each project lands on one Follow screen that shows plan units, live runs, pull requests with CI, the roadmap phase and shipped versions, and a run that needs an answer is pinned at the top. The Art Deco Gold direction uses an obsidian canvas with champagne-gold precision on web, warm alabaster with antique burnished gold in light mode, and luminous gold in high-contrast dark. Translucent macOS-style glass is confined to structural chrome and floating overlays; dense operational rows stay matte and high-contrast. Status is a fixed four-color system with copper-tangerine attention, separated from gold by at least 35 degrees of OKLCH hue. Web typography is self-hosted Syne Variable, Plus Jakarta Sans Variable and JetBrains Mono Variable; iOS keeps Atkinson Hyperlegible Next and Commit Mono until the native follow-up. Motion is 120–180ms on one easing for state changes, with a governed 240ms overlay entrance and no springs."

colors:
  # --- Dark: Obsidian Gold ---
  accent: "#dfb856"
  accent-hover: "#f6cf6d"
  accent-pressed: "#cfa845"
  accent-soft: "rgba(223,184,86,0.06)"
  on-accent: "#0b0906"
  ink: "#e6e4e0"
  ink-muted: "#cec8c0"
  ink-subtle: "#a39d95"
  ink-tertiary: "#98938b"
  ink-disabled: "#77726a"
  control: "#7d7870"
  canvas: "#0a0806"
  surface-1: "#110e0a"
  surface-2: "#19150e"
  surface-3: "#221c13"
  surface-4: "#2b2318"
  lining-faint: "#27231d"
  lining: "#46423b"
  lining-strong: "#7d7870"
  lining-bright: "#d7d1c9"
  status-urgent: "#f26b6b"
  status-attention: "#f97316"
  status-healthy: "#22c58b"
  status-neutral: "#9ea3ad"
  status-urgent-soft: "rgba(242,107,107,0.14)"
  status-attention-soft: "rgba(249,115,22,0.14)"
  status-healthy-soft: "rgba(34,197,139,0.14)"
  status-neutral-soft: "rgba(158,163,173,0.14)"
  glint: "#dfb856"
  glint-silver: "#d7d1c9"
  overlay: "rgba(2,1,0,0.72)"
  scrim: "rgba(2,1,0,0.5)"
  # --- Light: Alabaster Antique ---
  light-canvas: "#f7f5f0"
  light-surface-1: "#ffffff"
  light-surface-2: "#f4f1ec"
  light-surface-3: "#f1eee9"
  light-surface-4: "#edebe6"
  light-ink: "#25231e"
  light-ink-muted: "#403b30"
  light-ink-subtle: "#60594e"
  light-lining-faint: "#e1d9cd"
  light-lining: "#b6aea2"
  light-lining-strong: "#817b6f"
  light-lining-bright: "#3a352a"
  light-accent: "#876002"
  light-accent-hover: "#795500"
  light-accent-pressed: "#6b4b00"
  light-on-accent: "#f8f5ee"
  light-status-urgent-ink: "#b91c1c"
  light-status-attention-ink: "#b84309"
  light-status-healthy-ink: "#04634b"
  light-status-neutral-ink: "#4b5563"
  # --- High contrast dark: Obsidian Luminous ---
  hc-canvas: "#080706"
  hc-surface-1: "#0f0d0a"
  hc-surface-2: "#17130f"
  hc-surface-3: "#1f1a14"
  hc-surface-4: "#272119"
  hc-ink: "#e5e3df"
  hc-accent: "#f2cf6d"
  hc-on-accent: "#0a0907"
  hc-status-attention: "#ff9248"

typography:
  display:
    fontFamily: "Syne Variable"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.5px
  headline:
    fontFamily: "Syne Variable"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.2px
  title:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: 0
  body:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  body-strong:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: 0
  caption:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0.1px
  micro:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0.4px
  button:
    fontFamily: "Plus Jakarta Sans Variable"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: 0.1px
  mono:
    fontFamily: "JetBrains Mono Variable"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: 0
  mono-sm:
    fontFamily: "JetBrains Mono Variable"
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

materials:
  glass-chrome-alpha-dark: 0.84
  glass-chrome-alpha-light: 0.86
  glass-chrome-alpha-hc: 0.96
  glass-overlay-alpha-dark: 0.90
  glass-overlay-alpha-light: 0.90
  glass-overlay-alpha-hc: 0.97
  blur-chrome: 16px
  blur-overlay: 24px
  duration-sheet: 240ms
  specular-top: "rgba(255,255,255,0.14) dark / rgba(255,255,255,0.62) light"
  gold-hairline: "rgba(accent,0.34) dark / rgba(accent,0.38) light"
  shadow-glass: "0 24px 64px rgba(0,0,0,0.42), 0 2px 8px rgba(0,0,0,0.26)"
  shadow-lift: "0 8px 24px rgba(0,0,0,0.26), 0 1px 2px rgba(0,0,0,0.20)"

motion:
  duration-fast: 120ms
  duration-base: 150ms
  duration-slow: 180ms
  pulse: 1600ms
  ease-standard: "cubic-bezier(0.2, 0, 0, 1)"
  reduced: "0ms"
---

# Tallyline Design System 2.0 — Art Deco Gold + Techno Glass

Obsidian vault glass framed in precision-milled Art Deco gold. macOS-quiet translucency belongs on floating chrome and overlays; operational data stays matte, dense and legible. Champagne gold is the single chromatic accent and is never a status color.

The contract has three layers:

1. **Tokens:** 32 color-only values in `packages/silver-lining/tokens.json` plus the dedicated `materials` block. `pnpm --filter @tallyline/silver-lining generate` writes all parity outputs.
2. **Materials:** M0 ambient canvas, M1 matte operational, M2 translucent chrome, M3 floating glass, M4 tactile controls. Glass utility classes come only from `silver-lining.css`.
3. **Product surfaces:** Follow-first workspace screens on web, color-token parity on iOS.

## Overview

Tallyline is a high-frequency operator console for issues, plans, runs, pull requests and agents. The Art Deco Gold direction replaces flat Dispatch surfaces with a dark-first obsidian base, warm alabaster light theme and luminous high-contrast mode. It keeps the dense 13px body, 32–40px pointer rows and keyboard-first interaction model unchanged.

Core palette inputs:

| Theme | OKLCH base | Generated accent | Generated on-accent |
|---|---|---|---|
| Dark | `L 0.145, C 0.008, H 78` | `#dfb856` | `#0b0906` |
| Light | `L 0.964, C 0.012, H 82` | `#876002` | `#f8f5ee` |
| HC-Dark | `L 0.13, C 0.006, H 78` | `#f2cf6d` | `#0a0907` |

The generator clamps every derived color to the floors below. `status-attention` is a fixed copper-tangerine at least 35° of OKLCH hue away from gold. Gold means action, link, focus, selection and agent provenance only.

## Colors

Color semantics are fixed:

| Meaning | Dark token | Light token | HC token |
|---|---|---|---|
| Urgent / failing | `#f26b6b` | `#b91c1c` | `#ff8a8a` |
| Attention / review | `#f97316` | `#b84309` | `#ff9248` |
| Healthy / done | `#22c58b` | `#04634b` | `#34d399` |
| Neutral | `#9ea3ad` | `#4b5563` | `#cbd5e1` |
| Accent / provenance | `#dfb856` | `#876002` | `#f2cf6d` |

Rules:

- Never use gold as a status color. In-review and attention states use platinum (`lining-bright` / `ink-muted`) or copper-tangerine paired with geometric icons.
- Status never relies on color alone; icon shape and text label always accompany it.
- Accent fills cover a small fraction of the screen. Selected rows carry a 2px gold bar and a 6% `accent-soft` wash.
- Pure `#000000` canvas and `#ffffff` text are banned. Dark canvas L stays at or above 0.13; brightest text stays at or below 0.96.
- Text roles hold 12:1 (`ink`), 7:1 (`ink-muted`), 4.5:1 (`ink-subtle`/`ink-tertiary`), 3:1 (disabled/controls) across all five surfaces. Dark `ink` stays under the 16:1 ceiling.

## Typography

Web is self-hosted through `@fontsource-variable/*`, satisfying `font-src 'self' data:`:

| Role | Web family | Usage |
|---|---|---|
| Display | `Syne Variable` | Hero headlines, page titles, empty-state headlines, KPI numerals |
| UI sans | `Plus Jakarta Sans Variable` | Navigation, dense rows, body, forms, buttons, tabs |
| Technical mono | `JetBrains Mono Variable` | Issue keys, SHAs, timestamps, counts, logs, keyboard caps |

Rules:

- Scale: `micro 11 / caption 12 / body 13 / body-lg 14 / title 15 / headline 17 / display 24`. Nothing below 11px.
- Weights: 400, 500, 600 and 700 for display. Numeric data uses tabular numerals.
- Display tracking is tight (-0.025em to -0.035em) only at display sizes; dense UI remains neutral.
- Running text caps at 72ch. Titles truncate with a tooltip; issue keys never truncate.
- Metric-override fallback `@font-face` rules lock swap layout shift at zero.
- Inter, Roboto and Geist remain banned as branded faces.

## Layout

- **Shell:** 232px sidebar (resizable 200–320px, collapsible 56px), 48px header strip, main workspace.
- **Panes:** list → peek (480–720px) → detail. Widths persist per view.
- **Grid:** 4px base; spacing tokens `4 8 12 16 24 32`.
- **Density:** compact 32px, default 36px, comfortable 40px on pointer; 44px touch hit regions. Desktop operational rows stay at or below 40px.
- **Breakpoints:** ≥1440px full shell and docked peek; 1024–1439px overlay peek; 640–1023px drawer sidebar; <640px single column with bottom bar.
- **Z-order:** base content < sticky chrome < mobile bottom bar < blur-free scrim < floating glass overlay < toast.

## Information Architecture

The sidebar has four sections plus project tabs: Follow, Issues, Board, Roadmap and Settings. Follow is the project landing screen. Every routed surface preserves filters, scroll, drafts, pane widths and density across navigation.

Keyboard-first navigation remains canonical:

- `Cmd/Ctrl+K` opens the command palette, covering every available action.
- Single keys: create, edit title, state, priority, assignee, labels, select, actions.
- `g` navigation keeps `g i`, `g b`, `g t`, `g r`, `g c`, `g a`, `g s`, `g p`, `g e`, `g ,`.
- `j`/`k`, arrows, `Enter`, `Space`, `Esc` and `?` behave as before.

Deep links remain stable: project Follow at `/projects/:id?sel=<item>` and run detail at `?run=<sessionId>`.

## The Follow Screen

Follow is the project landing screen. It shows plan units, live runs, pull requests with CI, roadmap phase and shipped versions. A run waiting on a human is pinned at the top with a recommended action.

- Sticky group headers use `sl-glass-chrome`; desktop list rows stay matte and 36px high.
- The mobile/overlay run sheet uses `sl-glass-overlay` below 1024px and becomes a matte docked pane at wider widths.
- In-review state uses platinum and a geometric state icon, never gold.
- Long-running work shows determinate progress where possible; skeletons match final geometry.
- Live updates never move the row under focus or the pointer.

## Control Kit

Shared web primitives live in `@tallyline/silver-lining/react`: Button, ButtonLink, IconButton, Input, Textarea, Select, Checkbox, Field, Menu, Row, Table, Section, Skeleton, SkeletonRegion, EmptyState, ErrorState and Notice. Every control carries `data-sl-control` and keeps `::before` reserved for the 44pt `TOUCH_HIT` expansion.

Materials:

| Tier | Surfaces | Rules |
|---|---|---|
| M0 Ambient Canvas | App backdrop, auth shell, landing stage | Solid canvas with tokenized warm-gold bloom only on marketing/auth |
| M1 Matte Operational | Follow panels, issue rows, board cards, tables, detail body, run streams, review queue | Opaque surface ladder, 1px hairlines, zero backdrop-filter, ≤40px rows |
| M2 Translucent Chrome | Sticky headers, sticky table heads, mobile drawer, mobile bottom bar, floating bulk bar | `sl-glass-chrome`: alpha ≥0.82 dark/light, ≥0.96 hc-dark; 16px blur; specular top rim |
| M3 Floating Glass | Command palette, Peek overlay, Follow sheet, Quick Create, Keymap, Menu, Picker, ProjectSwitcher, ThemeToggle, Toast, chart tooltip | `sl-glass-overlay`/`sl-glass-popover`: alpha ≥0.88 dark/light, ≥0.96 hc-dark; 24px blur; gold hairline; glass shadow; Deco corners |
| M4 Tactile Controls | Buttons, inputs, checkboxes, toggles | Gold primary with sheen and inset specular rim; secondary machined surface; crisp 4–6px corners; press scale 0.98 |

Material tokens are `--sl-glass-chrome`, `--sl-glass-overlay`, `--sl-glass-popover`, `--sl-specular-top`, `--sl-gold-hairline`, `--sl-sheen-gold`, `--sl-ambient-bloom`, `--sl-blur-chrome` (16px), `--sl-blur-overlay` (24px), `--sl-shadow-glass`, `--sl-shadow-lift` and `--sl-duration-sheet` (240ms). They derive from the active theme inputs.

Deterministic fallbacks:

- `prefers-reduced-transparency: reduce` and unsupported `backdrop-filter` drop blur and switch to opaque surfaces.
- `forced-colors: active` uses `Canvas` / `CanvasText` borders and removes shadows and Deco pseudo-elements.
- Portaled overlays mount on `document.body`; never place backdrop-filter on a container that owns fixed/absolute overlay children.

## States

Every async surface has loading, empty, error and degraded states.

- **Loading:** geometry-matched skeletons, no spinners. Long waits show one quiet line and Retry after ~4s.
- **Empty:** distinguish first-run, filtered-empty, permission-empty and error-empty. Each states what appears and one next action.
- **Error:** isolate failures to the failed region; route boundary only for catastrophic failure; copy says what to do next without raw status codes.
- **Selected rows:** 2px gold left bar, 6% accent wash, text elevated to `ink`/`ink-muted`, inset focus ring.
- **Focus:** 2px gold focus ring, inset where `content-visibility: auto` clips outer outlines. Sticky chrome always pairs with `scroll-mt-*` / `scroll-mb-*`.
- **Press:** primary controls use subtle 0.98 press scale, disabled under reduced motion; no hover-only affordances.
- **Degraded:** dropped streams show reconnecting status while reads remain live; writes explain why they are disabled.

## Elevation & Depth

Depth comes from the surface ladder, gold hairlines and macOS specular rims, not arbitrary drop shadows.

- M1 surfaces use at most 1px `lining-faint` dividers and inset focus borders.
- M2 chrome adds `inset 0 1px 0 var(--sl-specular-top)` and a gold hairline seam.
- M3 overlays use `sl-bezel-deco` for single-element stepped corner accents plus `shadow-glass`.
- Elevated matte elements such as `<DragOverlay>` may use `shadow-lift` with no backdrop-filter.

## Shapes

Radius stays on the existing scale: xs 4, sm 6, md 8, lg 10, xl 14, pill/full 9999. Art Deco character comes from stepped gold hairline frames and chamfer-like corner accents on a single element, not nested cards. Never nest rounded bordered cards.

## Motion

- State transitions use 120, 150 or 180ms on `cubic-bezier(0.2, 0, 0, 1)`.
- Overlay and sheet entrances may use the governed 240ms `--sl-duration-sheet`, transform and opacity only.
- No springs, bounce, zoom, or stagger. Under `prefers-reduced-motion`, durations resolve to `0ms`.
- Nothing animates at rest except the bounded skeleton/live pulse.

## Voice & Copy

- Address the operator directly and name the action: "Send back to agent", "Archive 3 issues".
- Errors state what failed and the next step. No apology, no raw code unless useful.
- Empty states state what will appear and how to start.
- Relative times within seven days, absolute time in tooltip, tabular numerals everywhere.
- Never expose the word "AI" in customer-facing copy. The glint marks agent provenance.

## Imagery

Brand imagery uses obsidian/alabaster surfaces, gold hairlines and geometric Deco framing. No purple/indigo gradients, generic AI sparkles, stock illustrations or raster UI screenshots. Landing screenshots are 1280×800 WebP and use real product states.

## Components

- Buttons: four variants (primary gold, secondary plate, ghost, danger) with clear focus and disabled states.
- Inputs: recessed wells, gold focus edge, visible invalid and helper text.
- Menus/popovers: M3 glass, keyboard navigable, Escape returns focus, one-open coordination.
- Rows/tables: M1 matte, 32/36/40px, tabular numerals, sticky headers use chrome glass with separated borders.
- Notices: copper-tangerine attention, urgent red or emerald success with a stepped border and one action.

## Do's and Don'ts

Do:

- Keep dense operational surfaces matte and calm.
- Use gold for action, focus, selection and provenance only.
- Pair transition and shadow tokens with theme-derived values.
- Preserve hit regions, focus rings and scroll offsets under sticky chrome.

Don't:

- Put backdrop blur on scrolling tables, issue rows or board cards.
- Nest glass inside another backdrop-filter ancestor.
- Reuse gold for status, especially attention or in-review.
- Use raw colors, ad hoc gradients, Tailwind shadows or arbitrary font sizes.
- Use `::before` on controls for decoration; it belongs to `TOUCH_HIT`.

## Accessibility

- WCAG 2.2 AA is the floor; axe must report zero violations in dark, light and targeted hc-dark at 1440px and 390px.
- Focus outlines remain visible with 2px gold ring; never remove them without replacement.
- Touch targets are 44 x 44 pt effective hit regions.
- Contrast checks cover all opaque surfaces plus worst-case glass composites over canvas and nested glass, and selected-row accent washes.
- Reduced transparency, reduced motion and forced-colors fallbacks are mandatory.

## Responsive Behavior

- 1440px+: full shell, docked peek, expanded navigation.
- 1024–1439px: overlay peek with glass frame; desktop sidebar stays matte.
- 640–1023px: drawer sidebar with a dedicated blur backdrop; mobile bottom bar uses chrome glass and safe-area inset.
- <640px: single-column operational feed, glass overlays mounted to body, no horizontal overflow.

## iOS Mapping

iOS receives regenerated color token parity only in this release. `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift` stays at exactly 32 color-only `#rrggbb`/`rgba(...)` tokens so `SilverLiningRGBA.parse` and `Theme.swift` keypaths keep working. Native iOS chrome still uses bundled **Atkinson Hyperlegible Next** and **Commit Mono** until the follow-up SwiftUI rewrite. iOS motion keeps 120/150/180ms on `cubic-bezier(0.2, 0, 0, 1)`; the 240ms sheet duration is web-only. Material tokens are intentionally excluded from the Swift color table.

## Enforcement Map

| Gate | What it checks | Command |
|---|---|---|
| Token/material generation | Five generated outputs match source | `pnpm --filter @tallyline/silver-lining generate` and `pnpm test:token-parity` |
| Contrast | 32-token floors, glass composites, accent wash, hue separation | `pnpm test:contrast` |
| Design lint | Token-only colors, material utility allow-lists, no raw gradients/blur/shadows, motion budget, fonts, focus, kit-only controls | `pnpm lint:design` |
| Unit/property tests | Generator invariants, docs sync, React kit, appearance cookies | `pnpm test` |
| Design audit | Rendered surfaces, row heights, overflow, audit report | `pnpm --filter @tallyline/design-audit audit:md` |
| Browser a11y | axe dark/light/hc-dark at desktop and mobile sizes | `pnpm --filter @tallyline/e2e test -- --project design-gate` |
| Bundle budget | Initial ≤200kB and total ≤750kB gzipped JS | `node tools/e2e/scripts/bundle-budget.mjs` |
| Brand export | Token-driven marks, no legacy azure/navy, path hash preserved | `node tools/brand/verify.mjs` |
| iOS parity | Core Swift token parsing and contrast tests | `cd apps/ios && TALLYLINE_CORE_ONLY=1 swift test` |
