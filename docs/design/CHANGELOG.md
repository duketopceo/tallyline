# Design changelog

The version of `DESIGN.md` (its front matter `version`) and what changed in the
contract. The latest heading must match that version; `design-md.test.ts`
enforces it. A design release is tagged `design-vX.Y.Z` (see
`docs/releasing.md`).

## 2.0.0 — 2026-12-29

Design v2: Art Deco Gold + Techno Glass, balancing obsidian precision with
transparent macOS-style chrome and warm alabaster light mode. Plan:
`docs/plans/2026-12-29-001-feat-art-deco-techno-glass-redesign-plan.md`.

### Contract

- DESIGN.md rewritten as the v2 contract with Art Deco Gold palette, material
  hierarchy M0–M4, four themes (dark, light, high-contrast dark and system),
  and dual typography: self-hosted Syne Variable, Plus Jakarta Sans Variable
  and JetBrains Mono Variable on web; Atkinson Hyperlegible Next and Commit
  Mono retained for iOS until the native follow-up.
- Gold is the single accent for action, link, focus, selection and provenance.
  Status attention stays copper-tangerine, separated from gold by at least 35°
  of OKLCH hue. Gold is never a status color.

### Tokens and materials

- OKLCH palette inputs move to dark `L 0.145 C 0.008 H 78`, light
  `L 0.964 C 0.012 H 82` and hc-dark `L 0.13 C 0.006 H 78`; accents resolve to
  dark `#dfb856`, light `#876002` and hc-dark `#f2cf6d`.
- 32 color-only tokens remain unchanged for Swift parity. A new `materials`
  block adds glass chrome, overlay and popover alphas, specular rims, gold
  hairlines, gold sheen, ambient bloom, 16px/24px blurs, glass/lift shadows and
  the 240ms sheet duration, all derived from theme inputs.
- Added utilities `sl-glass-chrome`, `sl-glass-overlay`, `sl-glass-popover`,
  `sl-bezel-deco`, `sl-sheen-gold` and `sl-ambient-bloom`, plus reduced
  transparency, no-backdrop-filter, forced-colors and reduced-motion fallbacks.
- Contrast audit extended to worst-case glass composites and selected-row
  accent washes, plus accent/status hue separation.

## 1.0.0 — 2026-11-30

Design v1: Tallyline redesigned for following agents, unified across web and iOS
and enforced by tests. Plan:
`docs/plans/2026-11-29-0440-feat-design-v1-follow-agents-plan.md`.

### Contract and information architecture

- Follow-first IA: each project lands on one Follow screen (plans and units,
  live runs, pull requests with CI, roadmap phase, versions), with a run that
  needs an answer pinned at the top. The web sidebar has four sections plus
  project tabs (Follow, Issues, Board, Roadmap, Settings); iOS tabs are
  Following, Issues, Review and Search.
- Motion: 120, 150 and 180 ms on `cubic-bezier(0.2, 0, 0, 1)`, for state
  changes only. No springs, zoom transitions or symbol effects.
- iOS list and settings screens are kit ScrollView pages of hairline rows;
  `List` stays only where selection or swipe needs it.

### Tokens

- One source, `packages/silver-lining/tokens.json`, for colour, spacing (4 px
  base), radius, type and motion. It generates the web CSS, the Tailwind theme
  and the Swift tokens; a parity check fails on drift.

### Kits

- Web: `@tallyline/silver-lining/react`: Button, ButtonLink, IconButton,
  Input, Textarea, Select, Checkbox, Menu, Row, Table, Section, Skeleton,
  EmptyState, ErrorState and Notice, all with focus-visible and token-only
  styling.
- iOS: `TallylineDesign/Kit`: TLButton and its styles, TLIconButton, TLField,
  TLRow, TLSection, TLMenu, TLPicker, TLToggleStyle, TLSkeleton, TLEmptyState,
  TLErrorState and TLFont. Brand fonts (Atkinson Hyperlegible Next, Commit
  Mono) ship in the app and both extensions.
- Charts are token SVG with direct labels and no gridlines; recharts is gone.

### Surfaces

- Every web surface and every iOS screen uses its kit. Every async web route
  has its own loading and error state; static pages are exempt.

### Gates (zero tolerance)

- Web: design lint (raw colours, nested cards, overlay shadows, gradients and
  glass, banned fonts, tabular numbers, async states, focus-visible, motion
  budget, kit-only controls) with no allowlist, and a rendered design gate
  over 47 screens at 1440 and 390 px in both themes (overflow, clipping,
  fonts, kit controls, row height, axe) with no baseline.
- iOS: SourceLint with no baselines, and accessibility audits on every primary
  screen at default and XXXL sizes with no exception lists. Two documented
  system-UI carve-outs: the iOS 26 search field clipping its own placeholder,
  and elements inside the system keyboard.

## 1.0.0-rc.1 — 2026-11-29

- DESIGN.md rewritten as the v1 contract (U1): the Follow screen spec, the
  status table, per-panel empty and error copy, and the motion retune. The
  contract every later unit was checked against.

## alpha — 2026-10-08

- First DESIGN.md: the Silver Lining visual language (neutral near-black
  canvas, metallic hairlines, signal azure accent, four status colours, dark
  first with a light theme).
