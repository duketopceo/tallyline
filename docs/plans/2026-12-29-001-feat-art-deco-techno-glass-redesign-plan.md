---
title: Art Deco Gold Techno Glassmorphism Redesign - Plan
type: feat
date: 2026-12-29
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# Art Deco Gold Techno Glassmorphism Redesign - Plan

## Goal Capsule

- **Objective:** Replace Tallyline's existing visual system (Dispatch on Silver Lining) with a from-scratch **Art Deco Gold + Techno Glassmorphism + macOS craft** design system across the design contract, OKLCH token and material pipeline, design-lint gates, React UI primitives, web application surfaces, brand assets, and iOS color token parity.
- **Authority hierarchy:** Repository safety and accessibility invariants > Product Contract (`R1`–`R20`, `AE1`–`AE6`, settled decisions) > Planning Contract (`KTD1`–`KTD10`) > Implementation Units (`U1`–`U10`).
- **Execution profile:** Code implementation across `packages/silver-lining`, `apps/web`, `tools/brand`, `tools/design-audit`, `tools/e2e`, `docs/`, and generated Swift parity in `apps/ios`. Zero new runtime JS animation or glass libraries.
- **Stop conditions:** Halt and surface a blocker if WCAG 2.2 AA contrast fails on any dark, light, or high-contrast surface (including worst-case glass composites), if initial or total JS bundle budgets exceed `200 kB` / `750 kB` gzipped, if iOS `TALLYLINE_CORE_ONLY=1 swift test` fails token parsing or contrast checks, or if `DESIGN.md` contract version bumps conflict with an open release tag.
- **Tail ownership:** Implementer owns atomic unit commits, regenerating all five token parity files, recapturing landing screenshots, regenerating `docs/design/v1/audit.md`, passing every command in the Verification Contract, and removing abandoned experimental code before declaring done.

---

## Product Contract

### Summary

Discard the Dispatch aesthetic in full and rebuild Tallyline's visual language around **Art Deco Gold, Techno Glassmorphism, and restrained macOS desktop craft** — dark-first obsidian surfaces with champagne gold precision, calibrated warm-alabaster light and high-contrast modes, translucent vibrancy on structural chrome and overlays, and razor-sharp matte surfaces on dense operational rows. The rewrite updates the design contract, OKLCH token and material generators, mechanical design-lint and contrast gates, shared React kit primitives, all web surfaces (workspace, Follow, Board, Issues, Detail, Review, Insights, Roadmap, Settings, Auth, Marketing, Legal), static brand assets, and iOS token parity while preserving keyboard-first workflows, backend/API/MCP/CLI behavior, and zero-tolerance quality gates.

### Problem Frame

Tallyline is an agent-native issue tracker used as a high-frequency daily console by engineers and operators. Its newly merged Dispatch aesthetic (warm flat graphite/chalk with Signal Azure accent and blanket bans on translucency, gradients, and surface depth) is intentionally utilitarian, which makes the product visually indistinguishable from generic dark-mode consoles.

An Art Deco Gold + Techno Glassmorphism + macOS craft direction creates an unmistakable visual signature: architectural stepped gold hairlines, liquid-glass macOS vibrancy on floating chrome, specular metallic rim highlights, and geometric display typography paired with dense technical telemetry. Executing this cleanly inside Tallyline requires solving four real tensions upfront rather than weakening quality gates:

1. **Legibility and GPU budgets vs. glassmorphism:** Unbounded `backdrop-filter` over dense scrolling tables, issue lists, and Kanban boards degrades text contrast, trips `axe-core` WCAG 2.2 AA checks, and drops scroll frame rates.
2. **Gold accent vs. status semantics:** Tallyline's current `status-attention` token (`#f59e0b` amber) sits in the same OKLCH hue band as gold; introducing a gold accent without separating `status-attention` makes warnings visually indistinguishable from primary actions and links.
3. **Light-mode gold contrast:** Bright metallic gold fails WCAG 4.5:1 on light surfaces unless calibrated to antique burnished gold on warm alabaster with mathematically verified foreground contrast.
4. **Hard mechanical gates:** Zero-tolerance ESLint/PostCSS rules (`no-gradient-glass`, `no-overlay-shadow`, `no-nested-card`, `motion-budget`), iOS Swift token-count/RGBA parsers, CSP `font-src 'self'`, and a `750 kB` total JS bundle budget (`589.5 kB` current baseline) reject naive rewrites unless the token architecture and lint rules evolve in lockstep.

### Visual Direction & Aesthetic System

**Visual Thesis:** *Obsidian vault glass framed in precision-milled Art Deco gold — macOS-quiet translucency on floating chrome, surgical matte legibility on operational data, and luminous geometric typography tuned for live agent telemetry.*

#### Core Palette Matrix (Verified against `packages/silver-lining/src/generator.ts`)

| Role | Dark Flagship (Obsidian Gold) | Light (Alabaster Antique) | HC-Dark (Obsidian Luminous) | Contrast / Hue Contract |
|---|---|---|---|---|
| OKLCH Base Input | `L 0.145, C 0.008, H 78` | `L 0.964, C 0.012, H 82` | `L 0.13, C 0.006, H 78` | Warm bronze-obsidian / warm alabaster; never `#000000` |
| OKLCH Accent Input | `#dfb856` (`H ~86°`, `ct 32`) | `#8c640c` (`H ~79°`, `ct 32`) | `#f2cf6d` (`H ~88°`, `ct 72`) | Generated `accent >= 4.5:1` on `canvas..surface-4` |
| `canvas` / `surface-1`..`4` | `#090705` → `#110e09` → `#19150e` → `#221c13` → `#2a2318` | `#f7f5f0` → `#ffffff` → `#f4f1ec` → `#f1eee9` → `#edebe6` | `#080706` → `#0f0d0a` → `#17140f` → `#1f1a14` → `#272119` | Dark steps `+0.025..+0.047 L`; `ink` 12:1–16:1 |
| `ink` / `ink-muted` / `ink-subtle` | `#e6e4df` / `#cec9c0` / `#a39d96` | `#25221e` / `#403a30` / `#60594e` | `#e5e3e0` / `#d4d0c9` / `#a6a29c` | Floors `12:1` / `7:1` / `4.5:1` across all 5 surfaces |
| `accent` / `hover` / `pressed` | `#dfb856` / `#f6cf6d` / `#cfa845` | `#876002` / `#795500` / `#6b4b00` | `#f2cf6d` / `#ffe8a9` / `#e1bf5c` | Dark `10.66:1` on canvas; Light `4.76:1` on `surface-4` |
| `on-accent` | `#0b0906` (`10.54:1`) | `#f8f5ee` (`5.21:1`) | `#0a0907` (`13.20:1`) | Strictly `>= 4.5:1` on `accent` |
| `status-urgent` | `#f26b6b` | `#b91c1c` | `#ff8a8a` | `>= 4.5:1` on all 5 surfaces |
| `status-attention` | `#f97316` (Copper-Tangerine) | `#b84309` (Deep Copper) | `#ff9248` (Bright Copper) | `>= 37°` OKLCH hue separation from Gold `accent`; `>= 4.5:1` on `surface-4` |
| `status-healthy` | `#22c58b` | `#04634b` | `#34d399` | `>= 4.5:1` on all 5 surfaces |
| `status-neutral` | `#9ea3ad` | `#4b5563` | `#cbd5e1` | `>= 4.5:1` on all 5 surfaces |

#### Material Hierarchy (Glassmorphism + macOS Vibrancy + Art Deco Gold)

| Material Tier | Surfaces | Backdrop & Fill | Edge & Ornament | Constraints |
|---|---|---|---|---|
| **M0. Ambient Canvas** | App backdrop, auth shell, landing stage | Solid `--sl-canvas` with tokenized radial warm-gold ambient bloom (`sl-ambient-bloom`) on marketing/auth only (`pointer-events: none`, fixed) | None | Zero scroll-container blur; zero purple/indigo AI gradients |
| **M1. Matte Operational** | Follow panels, issue rows, Kanban cards (including `IssueListClient` inline board), tables, detail body, run streams, review queue, `<DragOverlay>` | Opaque `--sl-surface-1`..`3` | Single-element `1px` `--sl-lining-faint` dividers; active/selected rows carry a `2px` `--sl-accent` gold bar and contrast-checked `--sl-accent-soft` wash (selected text elevated to `ink`/`ink-muted`) | `<=40px` desktop row height; `content-visibility: auto` safe; zero `backdrop-filter` |
| **M2. Translucent Chrome** | Overlapping sticky chrome only (landing sticky nav, sticky list group headers, sticky table `<th>` cells, sticky review bar, mobile drawer, mobile bottom bar, floating bulk-action bar); non-overlapping flex headers (`PageHeader`, `FilterBar`, desktop `<aside>`, mobile top bar) stay crisp machined matte with gold hairlines | `--sl-glass-chrome` (`>=0.82` alpha in dark/light, `>=0.96` in `hc-dark`) + `backdrop-filter: blur(16px) saturate(1.4)` | Bottom/top `1px` `--sl-gold-hairline` + `inset 0 1px 0` `--sl-specular-top` macOS rim | Must set `scroll-mt-*`/`scroll-mb-*` on scroll targets; never `overflow: hidden` when hosting `<Menu>` |
| **M3. Floating Glass Overlay** | Command palette (`⌘K`), Peek overlay (`<1440px`), Follow sheet (`<1024px`), Quick Create, Keymap, `Menu`, `PickerPopover`, `ProjectSwitcher`, `ThemeToggle`, `Toast`, `SvgChart` tooltip | `--sl-glass-overlay` (`>=0.88` alpha in dark/light, `>=0.96` in `hc-dark`) + `backdrop-filter: blur(24px) saturate(1.5)` | Single-element stepped Art Deco frame: `1px` `--sl-gold-hairline` outer edge + `inset 0 1px 0` `--sl-specular-top` + tokenized `--sl-shadow-glass` + inset `::after` (`inset-0`) gold corner accents | Never nested inside an ancestor with direct `backdrop-filter`; scrims (`--sl-overlay`) stay blur-free |
| **M4. Tactile Deco Controls** | Primary/Secondary/Ghost/Danger buttons, inputs, checkboxes, segmented toggles | Primary: `--sl-accent` gold with subtle top-to-bottom metallic micro-sheen (`--sl-sheen-gold`, cleared via `bg-none` when disabled) and inset `box-shadow` top specular rim; Secondary: `--sl-surface-2` with `--sl-lining` | Crisp `4px`/`6px` corners (machined Art Deco chamfer feel, retaining existing `RADIUS` scale); `active:scale-[0.98] motion-reduce:active:scale-100` press feedback on pointer | `::before` reserved exclusively for 44pt `TOUCH_HIT`; never apply `overflow-hidden` to `Button`/`IconButton` |

#### Typography System (Self-Hosted Variable Fonts)

| Role | Font Family (`@fontsource-variable/*`) | Usage | Rules |
|---|---|---|---|
| Display (`--font-display`) | `Syne Variable` (`@fontsource-variable/syne`) | Marketing hero/section headlines, page headers (`2xl`), auth/empty-state headlines, KPI numerals | Tight negative tracking (`-0.025em` to `-0.035em`), weights `600`/`700`, metric-override fallback `@font-face` for zero CLS |
| UI Sans (`--font-sans`) | `Plus Jakarta Sans Variable` (`@fontsource-variable/plus-jakarta-sans`) | Navigation, dense `13px` issue rows, body copy, form controls, buttons, tabs | Weights `400`/`500`/`600`, sentence case, `font-feature-settings` kerning enabled; never Inter/Roboto/Geist |
| Technical Mono (`--font-mono`) | `JetBrains Mono Variable` (`@fontsource-variable/jetbrains-mono`) | Issue IDs (`TLY-402`), SHAs, timestamps, counts, run logs, keyboard caps (`<Kbd>`), CLI snippets | `font-variant-numeric: tabular-nums` enforced by ESLint `numeric-tabular` |

### Requirements

**Design Contract & Token Pipeline**
- R1. Replace `DESIGN.md` with contract version `2.0.0` defining the Art Deco Gold + Techno Glassmorphism + macOS aesthetic, and align `docs/design/CHANGELOG.md` and `docs/design/silver-lining.md` with the new contract.
- R2. Retain the 32 color-only tokens in `TOKEN_NAMES` formatted strictly as `#rrggbb` or `rgba(r,g,b,a)` so iOS `SilverLiningRGBA.parse` and `Theme.swift` consume the new palette without structural breakage.
- R3. Emit non-color web material tokens (`--sl-glass-chrome`, `--sl-glass-overlay`, `--sl-glass-popover`, `--sl-specular-top`, `--sl-gold-hairline`, `--sl-sheen-gold`, `--sl-ambient-bloom`, `--sl-blur-chrome`, `--sl-blur-overlay`, `--sl-shadow-glass`, `--sl-shadow-lift`, `--sl-duration-sheet`) through a dedicated `MATERIAL_TOKENS` section in `packages/silver-lining` generated outputs (`silver-lining.css`, `theme.generated.css`, `tokens.json`).
- R4. Derive glass alpha fills, specular highlights, and tinted shadows dynamically inside `generateTheme()` from `ThemeInput` (`base`, `accent`, `contrast`) so custom OKLCH themes saved in `sl-appearance` harmonize automatically without stale obsidian/gold leakage.

**Color, Gold Accent & Glass Contrast**
- R5. Ship three calibrated themes — dark flagship (`dark`: Obsidian + Champagne Gold), light (`light`: Warm Alabaster + Antique Burnished Gold), and high-contrast dark (`hc-dark`: Deep Obsidian + Luminous Gold) — passing all WCAG 2.2 AA+ contrast floors (`ink` 12:1–16:1 dark ceiling, `ink-muted` 7:1, `ink-subtle`/`accent`/`on-accent`/statuses 4.5:1, control boundaries 3:1) across all five surfaces.
- R6. Separate `status-attention` from the gold accent by shifting `status-attention` to copper-tangerine (`>=35°` OKLCH hue delta from gold in dark, light, and `hc-dark`), enforce that gold is never used as a status color, and remap legacy `accent`-colored status badges (`in_review` issues, `LiveBoardDemo` In Progress/In Review dots, `started` roadmap bars) to distinct non-gold status tokens (`lining-bright`/`ink-muted` platinum for `in_review`, `status-healthy` emerald for `started`, `status-attention` copper-tangerine for active review attention) paired with geometric status icons.
- R7. Enforce minimum glass opacity floors (`>=0.82` for chrome, `>=0.88` for floating overlays, `>=0.96` for `hc-dark`) and verify text/accent contrast against worst-case glass composites over `canvas` and `surface-4` in `packages/silver-lining/scripts/contrast.ts`.

**Typography & Micro-Aesthetics**
- R8. Self-host `Syne Variable`, `Plus Jakarta Sans Variable`, and `JetBrains Mono Variable` via `@fontsource-variable/*` inside `apps/web` to satisfy CSP `font-src 'self' data:`, pairing metric-override fallback `@font-face` rules so font swap introduces zero layout shift.
- R9. Apply single-element Art Deco stepped gold hairlines and macOS specular top rims via tokenized CSS utilities and `::after` pseudo-elements without violating `no-nested-card` or overwriting `::before` 44pt `TOUCH_HIT` targets.

**Surface Material Hierarchy & macOS Craft**
- R10. Replace binary `no-gradient-glass` and `no-overlay-shadow` bans with tokenized material governance in `@tallyline/silver-lining` ESLint and PostCSS rules: allow only generated `--sl-*` glass/sheen/shadow utilities on chrome/overlays while preserving zero-tolerance bans on raw colors, ad-hoc gradients, unapproved blur on scrolling content, off-scale typography, banned fonts, nested cards, and missing focus rings.
- R11. Apply macOS-style translucent vibrancy (`M2`/`M3`) exclusively to structural chrome, sticky bars, mobile drawers, and floating overlays while keeping scrolling operational content (`M1`: Follow rows, Issue list, Board cards, `<DragOverlay>`, tables, detail body, run streams, review queue) matte and high-contrast at `<=40px` desktop row height.
- R12. Eliminate `backdrop-filter` containing-block traps by portaling `ProjectSwitcher` and `ThemeToggle` to `document.body` and separating backdrop layers from containers that host positioned children.
- R13. Preserve operational state transition speed (`120–180ms` on `cubic-bezier(0.2, 0, 0, 1)`) for dense triage controls while adding a governed web overlay/sheet entrance token (`240ms`, transform/opacity only, zeroed under `prefers-reduced-motion`).

**Web Surfaces, Charts, Auth & Marketing**
- R14. Rewrite all 15 React primitives in `packages/silver-lining/src/react/*` and unify duplicate web chrome primitives (`components/app/ui.tsx`, `components/primitives.tsx`, `components/follow/atoms.tsx`, `components/settings/ui.tsx`, `dialog-frames.tsx`) onto the Art Deco Gold + Glass token system while retaining `data-sl-control` attributes and zero external runtime dependencies in the kit.
- R15. Redesign all authenticated workspaces (Shell, PageHeader, Follow, Issue List, Board, Issue Detail, Review Queue, Support, Portfolio, Activity, Notifications, Insights, Usage, Roadmap, Settings, Appearance Builder) and auth/legal routes while preserving all keyboard shortcuts, `Cmd+K` coverage, `data-follow-*` hooks, and desktop expanded `<nav aria-label="Primary">` SVG-free E2E invariants.
- R16. Redesign the marketing landing page and interactive `LiveBoardDemo` showcase with obsidian-gold Art Deco framing and macOS translucent window chrome while preserving `data-hero="static"` SSR hydration, `canvases: 0`, zero `/login` submit-button bounding-box shift, and `copy.test.ts` copy invariants (no word "AI", no raw `<button>` in `landing.tsx`).

**Accessibility, Performance & Cross-Platform Parity**
- R17. Add deterministic CSS fallbacks for `@media (prefers-reduced-transparency: reduce)`, `@supports not (backdrop-filter: blur(1px))`, and `@media (forced-colors: active)` so glass surfaces degrade to opaque high-contrast surfaces with `CanvasText`/`Highlight` borders.
- R18. Add `scroll-mt-*` / `scroll-mb-*` offsets beneath every sticky glass header and sticky bottom action bar to satisfy WCAG 2.4.11 (Focus Not Obscured), and keep `focus-visible` outlines inset (`-outline-offset-2`) inside `content-visibility: auto` rows and cards.
- R19. Regenerate all five token parity outputs (including `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift`), update static web brand SVGs/PNGs/favicons/OG cards via `tools/brand/export.mjs` driven from `tokens.json`, recapture all six `/public/landing/*.webp` screenshots, and regenerate `docs/design/v1/audit.md`.
- R20. Stay within existing JS bundle budgets (`<=200 kB` gzipped initial shared JS, `<=750 kB` gzipped total chunks), zero `axe-core` WCAG 2.2 AA violations across dark, light, and targeted `hc-dark` sweeps at `1440px` and `390px`, `CLS < 0.05`, and `INP < 200ms`.

### Key Decisions

- Full visual rewrite replacing Dispatch as Tallyline's default identity (session-settled: user-directed — chosen over extending Dispatch or shipping Art Deco Gold as a secondary selectable theme: user explicitly instructed to ignore the existing Tallyline design and perform a full rewrite). Governs R1, R5, R14, R15, R16.
- Aesthetic triad combining Art Deco Gold geometry, Techno Glassmorphism, and a restrained dash of macOS material and window craft (session-settled: user-directed — chosen over flat Dispatch surfaces or pure retro Art Deco without modern glass depth: user directed Art Deco, techno, glassmorphism, and a dash of macOS). Governs R1, R3, R8, R9, R11.
- Web-first full component rewrite with iOS receiving regenerated color token parity only (session-settled: user-approved — chosen over a simultaneous SwiftUI component rewrite and iOS font bundling pass so web ships cleanly without doubling native verification scope). Governs R2, R19.
- Confine translucent vibrancy and blur to structural chrome and floating overlays while keeping scrolling operational content matte and high-contrast (session-settled: user-approved — chosen over glassmorphism on scrolling issue rows and board cards to protect WCAG contrast, 60fps scrolling, and `<=40px` row scannability). Governs R7, R11, R17.
- Ship calibrated dark, light, and high-contrast dark modes plus existing custom OKLCH builder (session-settled: user-approved — chosen over dark-only so Tallyline retains automated light/dark/hc-dark accessibility guarantees). Governs R4, R5, R7, R20.
- Full web typography reset to self-hosted `Syne Variable`, `Plus Jakarta Sans Variable`, and `JetBrains Mono Variable` (session-settled: user-approved — chosen over keeping Atkinson Hyperlegible Next and Commit Mono on web so display headlines, macOS-clean UI density, and techno telemetry share one cohesive typographic voice). Governs R8.

### Acceptance Examples

- AE1. **Gold accent vs. attention status separation and worst-case glass contrast**
  - **Covers:** R5, R6, R7
  - **Given:** The regenerated `dark`, `light`, and `hc-dark` themes in `packages/silver-lining/tokens.json`.
  - **When:** `pnpm test:contrast` evaluates all 5 opaque surfaces plus worst-case composited `glass-chrome` and `glass-overlay` surfaces.
  - **Then:** Every ink, accent, `on-accent`, control, and status pair passes its WCAG 2.2 AA+ floor (`ink` stays `<=16:1` on dark), and `status-attention` sits at least `35°` away from gold `accent` in OKLCH hue across all three themes.
- AE2. **Custom OKLCH theme harmonization and clean cookie round-trip**
  - **Covers:** R4, R5
  - **Given:** A user with an existing 8-part `sl-appearance` custom cookie (including legacy Dispatch blue coordinates) visits `/settings/appearance`.
  - **When:** The page hydrates and the user switches between Custom, Light, Dark, and HC-Dark.
  - **Then:** Glass fill and hairline `--sl-*` variables derive dynamically from the custom theme's base and accent without hardcoded gold bleed, and switching to any preset strips 100% of inline `--sl-*` properties from `<html>`.
- AE3. **Sidebar popover positioning under glass chrome**
  - **Covers:** R12
  - **Given:** Desktop viewport (`1440x900`) in both expanded (`232px`) and collapsed (`56px`) sidebar states.
  - **When:** The user opens `ProjectSwitcher` or `ThemeToggle` from the sidebar.
  - **Then:** Each overlay renders portaled to `document.body` above `<main>` and sticky headers with zero clipping or containing-block offset, and Escape returns focus to its trigger.
- AE4. **Sticky glass header keyboard focus visibility**
  - **Covers:** R11, R18
  - **Given:** A scrolled Issue List, Table, Review Queue, or Marketing Landing page with sticky frosted chrome.
  - **When:** The user navigates rows via `j`/`k`, tabs through interactive controls, or activates an in-page anchor (`#pricing`).
  - **Then:** Every focused item clears the sticky glass bar via `scroll-mt-*` / `scroll-mb-*`, and `focus-visible` outlines remain fully visible inside `content-visibility: auto` rows and board cards.
- AE5. **Reduced transparency, reduced motion, and forced-colors degradation**
  - **Covers:** R13, R17
  - **Given:** Emulated `prefers-reduced-transparency: reduce`, `prefers-reduced-motion: reduce`, or `forced-colors: active` in Playwright.
  - **When:** The user opens the Command Palette (`⌘K`), Peek Drawer, and Follow Screen.
  - **Then:** `backdrop-filter` resolves to `none`, glass surfaces resolve to opaque theme surfaces, durations resolve to `0ms`, and borders render legibly with system high-contrast colors under `forced-colors`.
- AE6. **Marketing landing SSR hydration and `/login` zero-CLS stability**
  - **Covers:** R8, R16, R20
  - **Given:** Cold SSR requests to `/` and `/login` with self-hosted `@fontsource-variable/*` fonts.
  - **When:** Initial HTML parses and hydrates to `networkidle`.
  - **Then:** `/` emits `data-hero="static"` in SSR HTML transitioning to `data-hero="live"` with `canvases: 0` and zero hydration warnings, and `/login`'s primary submit button bounding box before and after `networkidle` is pixel-identical.

### Scope Boundaries

**In Scope**
- Complete rewrite of `DESIGN.md` (`2.0.0`), `docs/design/silver-lining.md`, `docs/design/CHANGELOG.md`, and `packages/silver-lining` token/material generation, React kit primitives, and design-lint/contrast/parity gates.
- Complete visual redesign of `apps/web` across workspace shell, overlays, Follow, Issues, Board, Detail, Review, Support, Portfolio, Insights, Usage, Roadmap, Settings, Auth, Legal, and Marketing Landing.
- Regenerating iOS color token parity (`SilverLiningTokens.generated.swift`), static web brand SVGs/PNGs/OG cards (`tools/brand/*`), landing screenshots (`/public/landing/*.webp`), and `docs/design/v1/audit.md`.

**Non-Goals**
- Backend API (`apps/api`), database schemas, MCP server (`apps/mcp-server`), CLI (`tools/cli`), push relay, or agent dispatch behavior changes.
- Introducing runtime JS animation/glass dependencies (Framer Motion, GSAP, custom WebGL glass shaders) that threaten the `750 kB` total JS bundle budget.
- Weakening WCAG 2.2 AA contrast floors, keyboard coverage, `data-sl-control` enforcement, or zero-tolerance `lint:design` ratchet discipline.

#### Deferred to Follow-Up Work
- **Full iOS SwiftUI Deco Glass component rewrite, native AppIcon, and native font swap:** Migrating `apps/ios` views (`TallylineDesign/Kit`), `apps/ios/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png`, `BrandFonts.swift`, `FontRegistrationTests.swift`, `project.yml`, `xtool.yml`, and `Info.plist`s from Atkinson/Commit Mono to the new font stack and SwiftUI `.ultraThinMaterial` gold chrome belongs in a dedicated iOS PR after web ships.
- **`open-computer` vendored CSS sync:** Running `packages/silver-lining/scripts/sync-open-computer.ts` against external `open-computer` checkouts stays a manual downstream sync.
- **Dormant Three.js dependency pruning:** Removing unused `three` / `@designcodeio/threeui` and legacy `tally-hero.tsx` from `apps/web` (which currently occupy part of the `750 kB` total chunk budget) is tracked separately so this redesign stays focused on active shipped surfaces.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Split 32 Color-Only `TOKEN_NAMES` from `MATERIAL_TOKENS` in `packages/silver-lining`.** Keeping `TOKEN_NAMES` strictly `#rrggbb` and `rgba(r,g,b,a)` preserves 100% compatibility with Swift `SilverLiningRGBA.parse`, `apps/ios/Sources/TallylineDesign/Theme.swift` keypaths, and `SilverLiningTokenTests.swift` (`count == 32`). Glass fills, blur radii (`16px`/`24px`), specular top highlights, metallic gold micro-sheens, elevation shadows, and the `240ms` web sheet duration emit into a dedicated `materials` block in `silver-lining.css`, `theme.generated.css`, and `tokens.json` (all prefixed `--sl-*` so `applyAppearance()` cleanly strips inline styles on preset switches).
- KTD2. **Solve Light-Mode Antique Gold and Custom `on-accent` Dead-Zones inside `generator.ts`.** Gold's high relative luminance forces light-mode accent to deep antique burnished gold (`#876002`, `Y <= 0.123`) so it clears `4.76:1` on alabaster `surface-4` while alabaster `on-accent` (`#f8f5ee`) clears `5.21:1` on `accent`. Add an outward lightness nudge in `generator.ts`'s `onAccent` solver so arbitrary user-chosen OKLCH accents in `/settings/appearance` can never stall in the `Y ~ 0.17–0.20` dead-zone where neither near-black nor near-white reaches `4.5:1`.
- KTD3. **Shift `status-attention` to Copper-Tangerine and Extend `contrast.ts` with Worst-Case Glass Composites.** Replacing `#f59e0b` amber with `#f97316` (dark), `#b84309` (light), and `#ff9248` (`hc-dark`) yields `37.9°–39.9°` OKLCH hue separation from champagne/antique gold while passing all 61 surface contrast pairs per theme (`183/183`). Extend `contrastPairs()` to alpha-composite `--sl-glass-chrome` (`>=0.82`) and `--sl-glass-overlay` (`>=0.88`) against both `canvas` and `surface-4` and verify `ink`, `ink-muted`, `ink-subtle`, and `accent` against the worst-case composite before CI passes.
- KTD4. **Upgrade Design-Lint Gates from Blanket Bans to Tokenized Material Governance.** Rather than disabling `no-gradient-glass.mjs`, `no-overlay-shadow.mjs`, `css-rules.ts`, or `tools/design-audit/audit.ts`, convert them into allow-token validators: raw `backdrop-blur-*`, raw `linear-gradient(...)`, Tailwind named shadows (`shadow-lg`), and arbitrary `shadow-[...]` remain zero-tolerance errors, while semantic generated utility classes (`sl-glass-chrome`, `sl-glass-overlay`, `sl-glass-popover`, `sl-sheen-gold`, `sl-bezel-deco`, `shadow-glass`, `shadow-lift`, `shadow-overlay`, `shadow-tooltip`) are explicitly permitted on chrome/overlay surfaces and banned on scrolling `Row`/`Table`/`BoardCard` primitives.
- KTD5. **Portal Sidebar Overlays and Isolate `backdrop-filter` Layers.** Because `Shell` mounts `ProjectSwitcher` (`fixed z-[70]`) and `ThemeToggle` (`absolute z-50`) inside `<aside>`, applying `backdrop-filter` directly to `<aside>` traps fixed children inside a new containing block. Portal both overlays to `document.body` via `createPortal` (preserving focus return, Escape, and outside-click), keep desktop `<aside>` on an architectural matte obsidian/alabaster surface with gold hairline divider (or a dedicated `-z-10` backdrop sibling only when translucent), and apply active `backdrop-filter` strictly to surfaces where layered content sits behind them (mobile drawer, sticky headers, floating panels, overlays).
- KTD6. **Single-Element Stepped Art Deco Framing & `::before` `TOUCH_HIT` Preservation.** Preserve `no-nested-card` and `TOUCH_HIT` (`packages/silver-lining/src/react/shared.ts`) by reserving `::before` exclusively for 44pt mobile hit expansion on interactive controls. Render macOS top specular rims and Art Deco double-hairline frames on a single DOM node via inset `box-shadow` tokens (`inset 0 1px 0 var(--sl-specular-top)`) and `::after` corner/edge hairlines (`pointer-events: none`).
- KTD7. **Pure-CSS Visual Craft within the `750 kB` Total JS Budget.** Current production chunks measure `589.5 kB` / `750 kB` gz (`130.6 kB` / `200 kB` initial). Ship zero new runtime JS libraries: all glassmorphism, metallic gold sheens, stepped bevels, and `120–180ms` / `240ms` sheet transitions compile into static CSS + WOFF2 variable fonts (excluded from JS chunk budgets). Keep `LiveBoardDemo` as the active landing hero (`canvases: 0`, `data-hero="static" -> "live"`).
- KTD8. **Self-Hosted Variable Font Stack with Exact `@fontsource-variable/*` Probe Alignment.** Install `@fontsource-variable/syne`, `@fontsource-variable/plus-jakarta-sans`, and `@fontsource-variable/jetbrains-mono` (satisfying CSP `font-src 'self' data:`), add metric-override `@font-face` fallbacks in `apps/web/app/globals.css` to lock `/login` and workspace CLS at `0`, and update `FONT_FAMILIES` in `tools/e2e/lib/layout-probes.ts` to match the exact registered family names (`"Syne Variable"`, `"Plus Jakarta Sans Variable"`, `"JetBrains Mono Variable"`).
- KTD9. **Unify Duplicate Web UI Primitives Before Surface Redesign.** Consolidate duplicate `Glint`/`Sparkle`, `Assignee`/`Avatar`, `StateGlyph`/`StatePill`, `PriorityGlyph`/`PriorityIcon`, and duplicate toast/dialog wrappers across `components/app/ui.tsx`, `components/primitives.tsx`, `components/follow/atoms.tsx`, `components/app/dialog-frames.tsx`, and `components/settings/ui.tsx` so every surface inherits one consistent Art Deco Gold + Glass implementation and zero lazy-mount flashes.
- KTD10. **Token-Driven Brand Asset Pipeline & `hc-dark` Browser A11y Coverage.** Refactor `tools/brand/export.mjs` to read colors from `packages/silver-lining/tokens.json` instead of hardcoded pre-Dispatch navy/azure hexes, preserve `mark.svg` path hash (`MARK_HASH` in `tools/brand/verify.mjs`) while recoloring strokes to obsidian/alabaster/gold, and add a targeted `hc-dark` axe sweep to `tools/e2e/tests/a11y.spec.ts` so high-contrast gold contrast is verified in a real browser.

### High-Level Technical Design

#### 1. Token & Material Compilation Pipeline

```mermaid
flowchart TB
  TI["ThemeInput OKLCH\n(dark / light / hc-dark / custom)"] --> GEN["generator.ts\n32 Color Tokens + Glass Composites"]
  MT["MATERIAL_TOKENS\n(blur, specular, gold sheen, shadows, sheet timing)"] --> EMIT["emit.ts / scripts/generate.ts"]
  GEN --> EMIT
  GEN --> CONT["scripts/contrast.ts\n183 Opaque + Worst-Case Glass Pairs"]
  EMIT --> CSS["silver-lining.css\n+ reduced-transparency / forced-colors"]
  EMIT --> TW["theme.generated.css\nTailwind v4 @theme + utility tokens"]
  EMIT --> JSON["tokens.json\nLint + Brand Export + E2E source"]
  EMIT --> TS["src/tokens.generated.ts\nWeb SSR + Manifest + QR"]
  EMIT --> SWIFT["SilverLiningTokens.generated.swift\n32 RGBA Color Tokens for iOS"]
  JSON --> LINT["lint:design\nTokenized ESLint + PostCSS Gates"]
  SWIFT --> IOS["ios.yml\nSilverLiningTokenTests + ContrastTests"]
```

#### 2. Material Layering, Stacking Context & Scroll-Offset Architecture

```mermaid
flowchart TB
  L0["M0 Ambient Canvas\n(--sl-canvas; subtle fixed gold bloom on Auth/Landing only)"]
  L1["M1 Matte Operational Content\n(Follow, Issue List, BoardCard, DragOverlay, Table)\ncontent-visibility: auto | inset focus ring | <=40px rows"]
  L2["M2 Translucent Chrome\n(Sticky headers, mobile top/bottom bars, mobile drawer)\n--sl-glass-chrome >=0.82 + blur 16px | scroll-mt/mb on targets"]
  L3["M3 Portaled Floating Glass Overlays\n(document.body: ProjectSwitcher, ThemeToggle, Pickers,\nCommandPalette, Peek <1440px, Dialogs, Toasts)\n--sl-glass-overlay >=0.88 + blur 24px + gold hairline"]
  SCRIM["Blur-Free Scrim (--sl-overlay)\nPrevents stacked mobile blur-on-blur"]

  L0 --> L1
  L1 --> L2
  L2 --> SCRIM
  SCRIM --> L3
```

#### 3. Phased Delivery Dependency Graph

```mermaid
flowchart TB
  U1["U1. Design Contract v2, OKLCH Gold & Material Tokens"]
  U2["U2. Tokenized Material Lint & Audit Gates"]
  U3["U3. Self-Hosted Variable Fonts & E2E Probes"]
  U4["U4. Silver Lining React Control Kit Rewrite"]
  U5["U5. App Shell, Translucent Chrome & Portaled Overlays"]
  U6["U6. Dense Operational Workspaces"]
  U7["U7. Techno-Deco Charts & Roadmap Timelines"]
  U8["U8. Auth, Settings, Appearance Builder & Legal"]
  U9["U9. Marketing Landing & Interactive Deco-Glass Hero"]
  U10["U10. Brand Assets, Landing Shots & Cross-Platform Verification"]

  U1 --> U2
  U2 --> U3
  U1 --> U4
  U2 --> U4
  U3 --> U5
  U4 --> U5
  U5 --> U6
  U5 --> U7
  U5 --> U8
  U3 --> U9
  U4 --> U9
  U6 --> U10
  U7 --> U10
  U8 --> U10
  U9 --> U10
```

### System-Wide Impact

- **CI & iOS workflow trigger:** Regenerating `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift` touches `apps/ios/**`, which automatically triggers `.github/workflows/ios.yml` (`core-linux` Swift tests and `app-macos` Simulator + `DesignGateTests`). Keeping `TOKEN_NAMES` color-only (`32` `#hex`/`rgba` entries) and core `MOTION` inside `0.12..0.18s` prevents iOS regressions.
- **Zero-tolerance design lint (`check.yml`):** `lint:design` runs with `noInlineConfig: true` and no allowlist file. `U1` and `U2` must land before (or atomically with) component rewrites so CI stays green on every commit.
- **Custom theme persistence:** Users holding legacy `sl-appearance=custom~...` cookies keep valid 8-part cookies; `generateCustom()` automatically computes matching glass and hairline `--sl-*` variables.
- **CSP & offline self-hosting:** All three variable fonts bundle locally via `@fontsource-variable/*`, requiring zero changes to `apps/web/lib/security-headers.ts` (`font-src 'self' data:`).
- **E2E & route audit contracts:** Updating `FONT_FAMILIES` (`tools/e2e/lib/layout-probes.ts`), keeping desktop `<nav aria-label="Primary">` free of `<svg>` elements (`tools/e2e/tests/sidebar.spec.ts`), preserving `data-sl-control` / `data-follow-*` / `data-hero` hooks, and regenerating `docs/design/v1/audit.md` keep Playwright and audit suites green.
- **Static assets:** `apps/web/lib/public-assets.test.ts` verifies every literal `/brand/*` and `/landing/*` path exists on disk; `tools/brand/verify.mjs` checks `mark.svg` geometry hash.

### Risks & Dependencies

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| `axe-core` contrast failure over translucent glass in dark/light/hc-dark overlays | High | High | Enforce `>=0.82` / `>=0.88` / `>=0.96` alpha floors, test worst-case glass composites in `contrast.ts` (`KTD3`), and run full Playwright `a11y.spec.ts` + targeted `hc-dark` sweep |
| `backdrop-filter` on `<aside>` traps `ProjectSwitcher` or `ThemeToggle` | High | High | Portal both overlays to `document.body` and never apply `backdrop-filter` to containers hosting unportaled `fixed` children (`KTD5`) |
| `Syne Variable` metric mismatch shifts `/login` submit button during font swap | Medium | High | Add metric-override fallback `@font-face` rules (`ascent-override`, `descent-override`, `size-adjust`) and lock single-line heading height (`KTD8`, `AE6`) |
| `content-visibility: auto` clips focus rings or stepped Deco borders on rows/cards | Medium | Medium | Use strictly inset hairlines and `focus-visible:-outline-offset-2` on `BoardCard` / `Row`, and disable `contentVisibility` during active drag (`U6`) |
| JS bundle exceeds `750 kB` total chunk limit (`589.5 kB` current baseline) | Low | High | Zero new runtime JS libraries (`KTD7`); gate every milestone with `node tools/e2e/scripts/bundle-budget.mjs` |
| `SilverLiningTokenTests.swift` or `SourceLintTests.swift` fails in `ios.yml` | Medium | High | Keep 32 `#hex`/`rgba` tokens in `TOKEN_NAMES`, keep core `MOTION` `120–180ms` on `(0.2, 0, 0, 1)`, isolate web material tokens in `MATERIAL_TOKENS`, and run `TALLYLINE_CORE_ONLY=1 swift test` (`KTD1`) |
| `TOUCH_HIT` `::before` overwritten by button sheen | Medium | Medium | Reserve `::before` strictly for 44pt mobile `TOUCH_HIT`; render specular rims via `::after` or inset `box-shadow` (`KTD6`) |
| Stacked mobile blur layers drop frame rate on iOS Safari | Medium | Medium | Keep overlay scrims blur-free (`--sl-overlay`), disable blur on `<DragOverlay>`, and cap concurrent mobile blurred surfaces to 1–2 (`U5`, `U6`) |

---

## Implementation Units

| U-ID | Title | Key Files | Depends On |
|---|---|---|---|
| U1 | Design Contract v2.0, OKLCH Gold Palette & Material Token Generator | `DESIGN.md`, `packages/silver-lining/src/{themes,generator,emit,appearance}.ts`, `scripts/contrast.ts`, `SilverLiningTokens.generated.swift` | — |
| U2 | Tokenized Material Governance (ESLint, PostCSS & Audit Gates) | `packages/silver-lining/eslint/rules/*`, `scripts/css-rules.ts`, `tools/design-audit/{audit.ts,audit.test.ts}`, `test/lint-*.test.ts` | U1 |
| U3 | Self-Hosted Art Deco / macOS Typography Pipeline & Font Probes | `apps/web/package.json`, `apps/web/app/{layout.tsx,globals.css}`, `tools/e2e/lib/layout-probes.ts` | U1, U2 |
| U4 | Silver Lining React Control Kit Rewrite | `packages/silver-lining/src/react/*`, `packages/silver-lining/test/react/*` | U1, U2 |
| U5 | App Shell, Translucent Chrome & Portaled Overlay Architecture | `apps/web/components/app/{shell,page-header,peek-body,dialog-frames,project-switcher,theme-toggle,picker-popover,toast,ui}.tsx`, `components/cycle-bar.tsx`, `command-palette*.tsx`, `primitives.tsx` | U3, U4 |
| U6 | Dense Operational Workspaces (Follow, Issues, Board, Detail, Review, Support, Portfolio) | `apps/web/components/follow/*`, `board-client.tsx`, `issue-list-client.tsx`, `issue-detail.tsx`, `review-queue.tsx`, `support-board.tsx`, `portfolio-overview.tsx` | U5 |
| U7 | Precision Techno-Deco Data Visualizations & Roadmap Timelines | `apps/web/components/{svg-chart,insights-charts,usage-charts,roadmap-client,roadmap-pulse}.tsx`, `lib/chart-geometry.ts` | U5 |
| U8 | Auth, Settings, Appearance Builder & Legal Surfaces | `apps/web/app/(auth)/login/page.tsx`, `components/account/auth-card.tsx`, `components/appearance-settings.tsx`, `components/settings/*`, `components/legal-doc.tsx` | U5 |
| U9 | Marketing Landing Page & Interactive macOS Deco-Glass Hero | `apps/web/app/(home)/page.tsx`, `components/landing/{landing,live-board-demo,copy-command,reveal}.tsx` | U3, U4 |
| U10 | Brand Assets, Static Exports, Landing Screenshots & Cross-Platform Verification | `tools/brand/{export,verify}.mjs`, `assets/brand/*`, `apps/web/public/{brand,landing}/*`, `tools/e2e/tests/a11y.spec.ts`, `docs/design/v1/audit.md` | U6, U7, U8, U9 |

### U1. Design Contract v2.0, OKLCH Gold Palette & Material Token Generator

- **Goal:** Establish the Art Deco Gold + Techno Glassmorphism + macOS design contract (`DESIGN.md` `2.0.0`), calibrate the three OKLCH gold palettes and copper-tangerine `status-attention` token, emit separated `MATERIAL_TOKENS` alongside the 32 color-only `TOKEN_NAMES`, and regenerate all five cross-platform parity artifacts.
- **Requirements:** R1, R2, R3, R4, R5, R6, R7, R17, R19
- **Dependencies:** None
- **Files:**
  - Modify: `DESIGN.md`, `docs/design/CHANGELOG.md`, `docs/design/silver-lining.md`
  - Modify: `packages/silver-lining/src/themes.ts`, `packages/silver-lining/src/generator.ts`, `packages/silver-lining/src/emit.ts`, `packages/silver-lining/src/appearance.ts`, `packages/silver-lining/scripts/contrast.ts`
  - Regenerate: `packages/silver-lining/silver-lining.css`, `packages/silver-lining/theme.generated.css`, `packages/silver-lining/tokens.json`, `packages/silver-lining/src/tokens.generated.ts`, `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift`
  - Modify tests: `packages/silver-lining/test/generator.test.ts`, `packages/silver-lining/test/design-md.test.ts`, `apps/web/lib/appearance.test.ts`
- **Approach:**
  1. Update `THEME_INPUTS` in `packages/silver-lining/src/themes.ts` to the verified Obsidian Gold (`dark`), Alabaster Antique Gold (`light`), and Luminous Obsidian Gold (`hc-dark`) inputs with copper-tangerine `status-attention` per KTD2 and KTD3; update `normalizeCustom()` fallback in `src/appearance.ts` to the new gold default while keeping the 8-part cookie wire format intact.
  2. Fix `onAccent` dead-zone nudging in `src/generator.ts` per KTD2 and add deterministic material derivation (`glass-chrome`, `glass-overlay`, `glass-popover`, `specular-top`, `gold-hairline`, `sheen-gold`, `ambient-bloom`, `shadow-glass`, `shadow-lift`) driven from `ThemeInput` plus worst-case alpha-composite checks in `contrastPairs()` (covering `glass-chrome`, `glass-overlay`, and selected-row `accent-soft` washes on `canvas..surface-4`, capping wash alpha or elevating selected text in `hc-dark` so `ink-subtle` never drops below `4.5:1`) per KTD3.
  3. Update `src/emit.ts` per KTD1 so `TOKEN_NAMES` remains 32 `#hex`/`rgba` color entries (preserving `SilverLiningTokens.generated.swift` and `Theme.swift`), while emitting `--sl-*` material tokens, semantic utility classes (`sl-glass-chrome`, `sl-glass-overlay`, `sl-glass-popover`, `sl-bezel-deco`, `sl-sheen-gold`, `sl-ambient-bloom`), `materials.durationSheet` (`240ms`, keeping `MOTION.duration` strictly `120/150/180ms` for iOS parity), and `@media (prefers-reduced-transparency: reduce)`, `@supports not (backdrop-filter: blur(1px))`, and `@media (forced-colors: active)` fallback blocks exclusively into `silver-lining.css`, `theme.generated.css`, and `tokens.json`.
  4. Rewrite `DESIGN.md` to version `2.0.0` (copying exact front-matter hexes directly from generated `tokens.json`, documenting the new web variable fonts as canonical for web while retaining Atkinson Hyperlegible Next and Commit Mono under `## iOS Mapping` until the follow-up iOS PR, and preserving all required headings), prepend `## 2.0.0` to `docs/design/CHANGELOG.md`, align `docs/design/silver-lining.md`, regenerate all five parity files, and update pinned Dispatch assertions in `test/generator.test.ts` and `test/design-md.test.ts` to assert the Art Deco Gold contract, dual web/iOS typography, and hue separation.
- **Execution note:** Implement `generator.ts` worst-case glass composite checks and `onAccent` dead-zone property tests first so `fast-check` proves palette invariants across 400 random OKLCH inputs before regenerating outputs.
- **Patterns to follow:** `packages/silver-lining/src/color.ts` pure OKLCH helpers, `packages/silver-lining/src/parity.ts` SHA-256 parity checks, `DESIGN.md` YAML front matter structure.
- **Test scenarios:**
  - Covers AE1. `contrastPairs()` passes all 61 opaque pairs plus worst-case composited `glass-chrome` (`>=0.82`) and `glass-overlay` (`>=0.88`) pairs for `dark`, `light`, and `hc-dark`, with `hc-dark` glass opacity `>=0.96`.
  - Covers AE1. OKLCH hue distance between `accent` and `status-attention` is `>=35°` across `dark`, `light`, and `hc-dark`.
  - `fast-check` property test over 400 random `ThemeInput` samples (including mid-luminance gold targets in the `Y ~ 0.17–0.20` band) verifies `on-accent` always clears `>=4.5:1` on `accent` without falling back to an invalid palette.
  - `parseAppearance()` parses legacy 8-part Dispatch custom cookies (`custom~0.16~0.006~65~0.68~0.15~245~30`) and `generateCustom()` derives harmonized `--sl-*` glass/hairline values matching the custom base hue.
  - `driftedFiles()` reports zero drift across all five generated files, and `SilverLiningTokenTests` + `ContrastTests` pass under `TALLYLINE_CORE_ONLY=1 swift test`.
  - `design-md.test.ts` passes with `version: 2.0.0`, matching `docs/design/CHANGELOG.md`, and all `DESIGN.md` front matter swatches within `deltaE <= 2`.
- **Verification:** `pnpm --filter @tallyline/silver-lining generate`, `pnpm test:contrast`, `pnpm test:token-parity`, `pnpm --filter @tallyline/silver-lining test`, and `cd apps/ios && TALLYLINE_CORE_ONLY=1 swift test` all pass with zero failures.

### U2. Tokenized Material Governance (ESLint, PostCSS & Audit Gates)

- **Goal:** Evolve `@tallyline/silver-lining` ESLint rules, PostCSS rules, and `tools/design-audit` from blanket glass/gradient/shadow bans to strict tokenized material governance that permits only generated `--sl-*` glass/metallic/shadow utilities on chrome and overlays while keeping raw/ad-hoc styling zero-tolerance banned.
- **Requirements:** R9, R10, R13
- **Dependencies:** U1
- **Files:**
  - Modify: `packages/silver-lining/eslint/index.mjs`, `packages/silver-lining/eslint/rules/no-gradient-glass.mjs`, `packages/silver-lining/eslint/rules/no-overlay-shadow.mjs`, `packages/silver-lining/eslint/rules/motion-budget.mjs`, `packages/silver-lining/eslint/rules/no-banned-font.mjs`
  - Modify: `packages/silver-lining/scripts/css-rules.ts`, `tools/design-audit/audit.ts`
  - Modify tests: `packages/silver-lining/test/lint-rules.test.ts`, `packages/silver-lining/test/lint-design-canary.test.ts`, `tools/design-audit/audit.test.ts`
- **Approach:**
  1. Update `no-gradient-glass.mjs` and `css-rules.ts` (`css/gradient-glass`) per KTD4 so arbitrary `backdrop-blur-*`, raw `bg-gradient-*`, and inline `linear-gradient(...)`/`radial-gradient(...)` remain blocked, while tokenized semantic utilities (`sl-glass-chrome`, `sl-glass-overlay`, `sl-glass-popover`, `sl-sheen-gold`, `sl-bezel-deco`, `sl-ambient-bloom`) and CSS declarations referencing `var(--sl-blur-*)` / `var(--sl-sheen-*)` / `var(--sl-ambient-bloom)` pass.
  2. Update `no-overlay-shadow.mjs`, `no-palette-color` (`eslint/index.mjs`), and `css-rules.ts` (`css/overlay-shadow`) to allow `shadow-glass`, `shadow-lift`, `shadow-overlay`, `shadow-tooltip`, `var(--sl-shadow-*)`, and tokenized `inset 0 1px 0 var(--sl-specular-top)` on overlays, sticky chrome, `sl-bezel-deco`/`sl-glass-*` containers, and JSX descendants of `<DragOverlay>` while continuing to reject raw Tailwind `shadow-md`/`shadow-xl`, arbitrary non-var `shadow-[...]`, and shadows on `Row`/`Section`/`BoardCard`.
  3. Update `motion-budget.mjs` (adding Tailwind v4 `duration-(--...)` validation) and `css-rules.ts` (`css/motion-budget`) per R13 to read `materials.durationSheet` (`240ms`) alongside `motion.duration` (`120/150/180ms`) from `tokens.json` without adding `240ms` to `MOTION.duration`, while still blocking springs, `animate-bounce`, stock `ease-out`, and unbudgeted durations.
  4. Keep `no-banned-font.mjs` blocking `Inter`, `Roboto`, and `Geist` (updating diagnostic messages to reference the new font stack), and align `tools/design-audit/audit.ts` and `audit.test.ts` so tokenized `shadow-(overlay|tooltip|glass|lift)` classes are excluded from `cardShadows` while purple/indigo AI gradients and un-tokenized shadows remain flagged.
- **Patterns to follow:** Existing zero-tolerance `ratchet.ts` architecture (`noInlineConfig: true`, zero allowlist files), rule fixture patterns in `test/lint-rules.test.ts`.
- **Test scenarios:**
  - `no-gradient-glass` rejects raw `backdrop-blur-md`, `bg-gradient-to-r from-amber-500`, and inline `backdropFilter: "blur(12px)"`, while accepting `sl-glass-chrome`, `sl-glass-overlay`, and `sl-sheen-gold`.
  - `no-overlay-shadow` rejects `shadow-lg` and `shadow-[0_4px_20px_black]` everywhere and rejects `shadow-glass` on `<Row>` / matte card components, while accepting `shadow-glass` / `shadow-lift` on overlays and tokenized bezel frames.
  - `motion-budget` accepts `duration-(--duration-fast)` and `duration-(--sl-duration-sheet)` on `--ease-standard`, while rejecting `duration-500`, `ease-in-out`, and `type: "spring"`.
  - `no-nested-card` still rejects nesting a `border rounded-md` element inside another card, while accepting single-element `sl-bezel-deco` framing.
  - `lint-design-canary.test.ts` passes end-to-end with zero-tolerance ratchet intact.
- **Verification:** `pnpm --filter @tallyline/silver-lining test` and `pnpm lint:design` pass with zero violations.

### U3. Self-Hosted Art Deco / macOS Typography Pipeline & Font Probes

- **Goal:** Replace Atkinson Hyperlegible Next and Commit Mono in `apps/web` with self-hosted `@fontsource-variable/syne`, `@fontsource-variable/plus-jakarta-sans`, and `@fontsource-variable/jetbrains-mono`, wire metric-override fallbacks for zero CLS, and align CSS/E2E font probes.
- **Requirements:** R8, R17, R20
- **Dependencies:** U1, U2
- **Files:**
  - Modify: `apps/web/package.json`, `pnpm-lock.yaml`
  - Modify: `apps/web/app/layout.tsx`, `apps/web/app/globals.css`
  - Modify: `tools/e2e/lib/layout-probes.ts`
  - Modify tests: `apps/web/lib/theme-tokens.test.ts`
- **Approach:**
  1. Add `@fontsource-variable/syne`, `@fontsource-variable/plus-jakarta-sans`, and `@fontsource-variable/jetbrains-mono` to `apps/web/package.json` and remove unused `@fontsource/atkinson-hyperlegible-next` and `@fontsource/commit-mono` from `apps/web/package.json` (leaving `apps/ios` bundled fonts untouched per scope).
  2. Verify exact `@font-face` `font-family` names emitted by the installed `@fontsource-variable/*` CSS files, import all three entrypoints in `apps/web/app/layout.tsx`, and map `--font-display`, `--font-sans`, and `--font-mono` inside `@theme inline` in `apps/web/app/globals.css` with metric-override fallback `@font-face` declarations (`size-adjust`, `ascent-override`, `descent-override`) per KTD8 so swap causes zero vertical shift.
  3. Keep `.sl-glass-*`, `.sl-bezel-deco`, `.sl-sheen-gold`, `.sl-ambient-bloom`, and reduced-transparency/forced-colors fallbacks solely in `silver-lining.css` (U1) so `globals.css` never overrides package fallbacks; limit new rules in `apps/web/app/globals.css` to `.font-display` tracking and scroll-padding defaults.
  4. Update `FONT_FAMILIES` and `probeFonts()` in `tools/e2e/lib/layout-probes.ts` to verify the exact registered variable font family names (`"Plus Jakarta Sans Variable"`, `"JetBrains Mono Variable"`, and `"Syne Variable"` when visible), and update `apps/web/lib/theme-tokens.test.ts` to test `theme.generated.css` for scale/material tokens and `apps/web/app/globals.css` for `--font-display`, `--font-sans`, and `--font-mono` bindings.
- **Execution note:** Keep `apps/web/lib/security-headers.ts` unchanged (`font-src 'self' data:`) and verify zero CSP font errors during dev/E2E load.
- **Patterns to follow:** Existing `@fontsource` imports in `apps/web/app/layout.tsx`, Tailwind v4 `@theme inline` wiring in `apps/web/app/globals.css`.
- **Test scenarios:**
  - `apps/web/lib/theme-tokens.test.ts` compiles Tailwind v4 with `theme.generated.css` (verifying spacing/radius/type scale tokens and `--sl-glass-*` bindings) and verifies `--font-display`, `--font-sans`, and `--font-mono` bindings from `apps/web/app/globals.css`.
  - Blocking `.woff2` requests in `design-gate.spec.ts` causes `probeFonts()` to report missing `"Plus Jakarta Sans Variable"` / `"Syne Variable"`, while normal loads pass with zero console CSP errors.
  - `node tools/e2e/scripts/bundle-budget.mjs` confirms JS chunk sizes remain within `<=200 kB` initial and `<=750 kB` total.
- **Verification:** `pnpm --filter @tallyline/web typecheck`, `pnpm --filter @tallyline/web test`, and `pnpm lint:design` pass clean.

### U4. Silver Lining React Control Kit Rewrite

- **Goal:** Redesign all 15 React primitives in `@tallyline/silver-lining/react` with Art Deco Gold tactile polish, macOS frosted popover depth, and single-element stepped hairlines while preserving `data-sl-control`, `TOUCH_HIT` `::before` isolation, and zero runtime dependencies.
- **Requirements:** R9, R11, R13, R14, R17, R18
- **Dependencies:** U1, U2
- **Files:**
  - Modify: `packages/silver-lining/src/react/shared.ts`, `button.tsx`, `icon-button.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `checkbox.tsx`, `field.tsx`, `menu.tsx`, `row.tsx`, `section.tsx`, `table.tsx`, `skeleton.tsx`, `skeleton-region.tsx`, `empty-state.tsx`, `error-state.tsx`, `notice.tsx`
  - Modify tests: `packages/silver-lining/test/react/button.test.tsx`, `icon-button.test.tsx`, `fields.test.tsx`, `menu.test.tsx`, `states.test.tsx`, `table.test.tsx`, `bundle.test.ts`, `helpers.ts`
- **Approach:**
  1. Keep `TOUCH_HIT` exclusively on `::before` in `src/react/shared.ts` per KTD6 (never adding `overflow-hidden` to `Button`/`IconButton`); add shared tokenized fragments for inset `box-shadow` specular top rims, single-element Deco bezel borders, and `active:scale-[0.98] motion-reduce:active:scale-100` press feedback.
  2. Upgrade `Button` / `ButtonLink` (`primary`: burnished champagne gold fill with subtle top-to-bottom `--sl-sheen-gold` cleared via `aria-disabled:bg-none disabled:bg-none` when disabled, dark obsidian `on-accent` text, and inset `box-shadow` specular top edge; `secondary`: machined obsidian/alabaster plate with `--sl-lining` and gold hover hairline; `ghost` and `danger` calibrated to match) and `IconButton` (frosted `sl-glass-popover` tooltip with viewport-edge alignment).
  3. Upgrade form controls (`Input`, `Textarea`, `Select`, `Checkbox`, `FieldShell`) with recessed matte dark/alabaster wells, gold `focus-visible` ring + `border-accent`, crisp Art Deco geometric checkmark stroke, and invalid `border-urgent` / `lining-bright` clarity.
  4. Upgrade `Menu` to `sl-glass-overlay` (`shadow-glass`, `border-gold-hairline`, `--sl-duration-sheet` subtle entrance opacity/translateY) while keeping `Row` (`32/36/40px` desktop, `44pt` touch, flat matte, gold `2px` left selection bar, selected text elevated to `ink`/`ink-muted` for `hc-dark` contrast, `focus-visible:-outline-offset-2`), `Section` (stepped gold micro-eyebrow hairline), and `Table` (switching from `border-collapse` to `border-separate border-spacing-0` so sticky `sl-glass-chrome` `<th>` cells composite cleanly across WebKit/Chromium, plus `scroll-mt-10` on rows and zero `overflow-hidden` clipping).
  5. Upgrade `EmptyState` (display `Syne Variable` headline + gold-accented architectural Tally geometric emblem), `ErrorState`, `Notice` (copper-tangerine attention / urgent / emerald single-element stepped border), and `Skeleton` / `SkeletonRegion` (subtle warm-gold shimmer pulse within `motion-safe:animate-pulse` budget).
  6. Refresh `test/react/button.test.tsx` inline snapshots and `states.test.tsx` / `helpers.ts` assertions (allowing only the exact tokenized `active:scale-[0.98] motion-reduce:active:scale-100` press class without weakening the general `scale-`/`transition-transform` guard) while verifying `bundle.test.ts` still proves zero external runtime imports.
- **Patterns to follow:** `data-sl-control` attributes and `expectTokensOnly` checks in `packages/silver-lining/test/react/helpers.ts`.
- **Test scenarios:**
  - `button.test.tsx` verifies all four variants (`primary`, `secondary`, `ghost`, `danger`), loading width stability, `aria-disabled` focusability, and `TOUCH_HIT` `before:*` classes remain intact alongside `after:*` specular styling.
  - `states.test.tsx` verifies `Row` and `Section` emit zero `backdrop-filter` and zero outward shadows, keeping dense lists strictly matte.
  - `menu.test.tsx` verifies `sl-glass-overlay` token classes, keyboard arrow/Home/End/Escape navigation, and single-open `sl-menu-open` coordination.
  - `table.test.tsx` verifies sticky header glass token class, `tabular-nums` alignment on numeric columns, and `scroll-mt-*` offset class on rows.
  - `bundle.test.ts` verifies every file in `src/react/` imports only `react` and `./*` with zero DOM access at module load.
- **Verification:** `pnpm --filter @tallyline/silver-lining build && pnpm --filter @tallyline/silver-lining test && pnpm lint:design` pass clean.

### U5. App Shell, Translucent Chrome & Portaled Overlay Architecture

- **Goal:** Redesign the core application chrome, sticky headers, peek drawer, command palette, popovers, dialogs, toasts, and brand mark with macOS vibrancy and Art Deco gold hairlines, while fixing the sidebar `backdrop-filter` containing-block trap and consolidating duplicate web UI primitives.
- **Requirements:** R9, R11, R12, R13, R14, R15, R17, R18
- **Dependencies:** U3, U4
- **Files:**
  - Modify: `apps/web/components/app/shell.tsx`, `page-header.tsx`, `filter-bar.tsx`, `peek-panel.tsx`, `peek-body.tsx`, `dialog-frames.tsx`, `picker-popover.tsx`, `project-switcher.tsx`, `theme-toggle.tsx`, `toast.tsx`, `live.tsx`, `ui.tsx`, `skeletons.tsx`
  - Modify: `apps/web/components/cycle-bar.tsx`, `command-palette.tsx`, `command-palette-dialog.tsx`, `quick-create.tsx`, `quick-create-dialog.tsx`, `keymap-overlay.tsx`, `keymap-dialog.tsx`, `tally-mark.tsx`, `primitives.tsx`, `follow/atoms.tsx`, `settings/ui.tsx`
  - Modify/add tests: `apps/web/components/state-helpers.test.tsx`
- **Approach:**
  1. Consolidate duplicate visual atoms per KTD9 (`Glint`/`Sparkle` -> single architectural 4-point gold glint; `Assignee`/`Avatar`; `StateGlyph`/`StatePill`/`StateDot` remapping `in_review` off gold onto `lining-bright`/`ink-muted` platinum + geometric icon per R6; `PriorityGlyph`/`PriorityIcon`) with temporary re-exports in `primitives.tsx` until U6/U7 migrate; keep distinct dialog/toast wrappers aligned visually without conflating their contracts.
  2. Eliminate the sidebar `backdrop-filter` containing-block trap per KTD5 (R12): never apply `backdrop-filter` directly on `<aside>` (render mobile drawer blur on a dedicated `-z-10 pointer-events-none absolute inset-0` backdrop sibling); for any overlay portaled to `document.body`, stamp `data-shell-portal` to exempt it from `Shell`'s `drawerRef` and `ThemeToggle`'s `root` outside-click handlers, and bridge `Tab`/`Shift+Tab` focus between the `ThemeToggle` trigger and its first/last popover items so `theme-toggle.spec.ts` (`Enter -> Tab -> Enter`) passes.
  3. Redesign `Shell` (`<aside>` matte architectural obsidian/alabaster on desktop with `1px` `--sl-gold-hairline` right seam, active `2px` champagne-gold rail indicator, zero `<svg>` elements inside expanded desktop `<nav aria-label="Primary">` to satisfy `sidebar.spec.ts`; frosted `sl-glass-chrome` mobile drawer backdrop layer and mobile bottom bar with blur-free scrims).
  4. Redesign `PageHeader`, `FilterBar`, and `CycleBar` as crisp machined non-overlapping flex headers with `--sl-gold-hairline` + `--sl-specular-top`, `Syne Variable` display page title with full-title tooltip on truncation, and gold segmented controls (never setting `overflow: hidden` so child `<Menu>` popovers never clip).
  5. Redesign `CommandPaletteDialog` (signature obsidian-glass `sl-glass-overlay` Spotlight-meets-Art-Deco frame, strictly `inset-0` `::after` gold corner accents and inset focus rings inside `overflow-hidden` shells, `JetBrains Mono` `<Kbd>` caps and colon-command prompt, preserving `dataset.paletteReady = "1"`), `QuickCreateDialog`, `KeymapDialog`, `PickerPopover`, `Toast`, and `PeekBody` (`sl-glass-overlay` when `fixed` `<1440px`; matte `bg-surface-1` with gold left seam when docked `static` `>=1440px`), updating `ModalFrame` and `PeekFrame` in `dialog-frames.tsx` in lockstep to prevent lazy-mount flash.
- **Patterns to follow:** Existing `PickerProvider` root mounting in `apps/web/components/app/providers.tsx`, `sidebar-nav.ts` / `goto-map.ts` parity, `dataset.paletteReady` E2E contract.
- **Test scenarios:**
  - Covers AE3. Opening `ProjectSwitcher` or `ThemeToggle` in expanded (`232px`) and collapsed (`56px`) desktop sidebar renders outside `<aside>` in `document.body` with non-clipped viewport coordinates and returns focus on Escape.
  - Covers AE5. Under emulated `prefers-reduced-transparency: reduce` and `forced-colors: active`, `CommandPaletteDialog`, `PeekBody`, and `PickerPopover` drop `backdrop-filter` and render opaque surfaces with visible borders.
  - Desktop `<nav aria-label="Primary">` contains zero `<svg>` elements when expanded (`sidebar.spec.ts` invariant), while mobile drawer and collapsed rail preserve accessible labels (`"Primary"`, `"Collapse sidebar"`, `"Expand sidebar"`, `"Quick actions"`).
  - Lazy-loading `CommandPaletteDialog` or `PeekPanel` transitions from `ModalFrame`/`PeekFrame` to hydrated content with matching dimensions and glass surface classes (zero layout jump or opaque flash).
- **Verification:** `pnpm --filter @tallyline/web typecheck`, `pnpm --filter @tallyline/web test`, `pnpm lint:design`, and Playwright `sidebar.spec.ts`, `theme-toggle.spec.ts`, and `command-palette` specs pass.

### U6. Dense Operational Workspaces (Follow, Issues, Board, Detail, Review, Support, Portfolio)

- **Goal:** Redesign Tallyline's primary working views around crisp matte surfaces (`M1`) framed by Art Deco gold headers, stepped dividers, copper-tangerine/emerald/urgent status clarity, and sticky glass controls (`M2`) without sacrificing `<=40px` desktop row density or drag/scroll smoothness.
- **Requirements:** R6, R9, R11, R15, R18
- **Dependencies:** U5
- **Files:**
  - Modify: `apps/web/components/follow/{follow-screen,panel,atoms,project-tabs,runs-panel,plans-panel,prs-panel,phase-panel,versions-panel,ci-cell,run-detail,unit-detail,pr-detail,project-summary,stream-status,follow-skeleton}.tsx`
  - Modify: `apps/web/components/{issue-list-client,board-client,issue-detail,issue-relations,session-timeline,review-queue,portfolio-overview,activity-feed,notifications-client,project-errors,project-updates,welcome-checklist,plan-next-cycle}.tsx`
  - Modify: `apps/web/components/support/support-board.tsx`
- **Approach:**
  1. Redesign the signature **Follow Screen** (`components/follow/*`): sticky `sl-glass-chrome` header and `ProjectTabs` with glowing gold underline indicator, pinned "needs answer" banner styled with a single-element stepped copper-tangerine/gold top-and-left hairline + clear CTA, crisp matte `36px` master rows (`data-follow-panel`, `data-follow-row`), tabular `JetBrains Mono` run/PR/CI metadata, and `sl-glass-overlay` detail slide-over sheet below `1024px` (matte docked pane at `>=1024px`) backed by a blur-free `--sl-overlay` scrim, `inert` on `[data-follow-master]`, Escape/scrim dismissal, and clean z-index clearance above `Shell`'s `z-30` mobile bottom bar.
  2. Redesign **Issue List, Inline Board & Triage** (`issue-list-client.tsx`): sticky `sl-glass-chrome` group headers (`36px`), matte rows (`32/36/40px`) with `scroll-mt-10` and `focus-visible:-outline-offset-2` (safe under `content-visibility: auto`), inline `layout === 'board'` cards sharing `BoardCard`'s matte surface and inset gold focus ring, and a floating `sl-glass-overlay` bulk-action pill bar with `scroll-mb-24` and clearance above `Shell`'s `z-30` mobile bottom bar when `selected.size > 0`.
  3. Redesign **Kanban Board** (`board-client.tsx`): matte `304px` column tracks with gold stepped column headers and count pills, matte `BoardCard` (`data-sl-control="board-card"`, inset gold hover/focus border, `focus-visible:-outline-offset-2`, removing `contentVisibility: "auto"` while `isDragging === true`), and an elevated matte-metallic `<DragOverlay>` (`bg-surface-3`, gold hairline, `shadow-lift`, zero `backdrop-filter` for 60fps Safari/Chrome drag).
  4. Redesign **Issue Detail, Review Queue, Support, Portfolio & Secondary Lists**: `Syne Variable` issue/project titles where display-scaled, sticky `sl-glass-chrome` review decision bar (`review-queue.tsx`) with dynamic scroll margin (`scroll-mb-16` closed, `scroll-mb-48` when `sendBack` textarea is open), single-element stepped Art Deco KPI strips on `portfolio-overview.tsx` with gold/emerald progress rings, and unified gold-accented SSE live stream indicators.
- **Patterns to follow:** `contentVisibility: "auto"` discipline in `issue-list-client.tsx`, `data-follow-panel`/`data-sl-control` attributes, `apps/web/components/follow/follow-skeleton.tsx` zero-spinner loading rules.
- **Test scenarios:**
  - Covers AE4. Navigating `issue-list-client` with `j`/`k` and scrolling `review-queue` keeps every focused row and interactive button clear of sticky glass headers and sticky bottom decision bar.
  - `design-gate.spec.ts` `probeRowHeight` confirms desktop rows on Follow, Issue List, Triage, and Portfolio remain `<=40px` with zero horizontal overflow or untitled clipping.
  - Dragging a `BoardCard` via pointer and keyboard (`m`, arrows, `Enter`) renders elevated matte `<DragOverlay>` with zero `backdrop-filter` and restores `contentVisibility` on drop.
  - All 6 Follow panels satisfy `data-sl-control^="skeleton|empty-state|error-state"` across loading, empty, and error states with zero spinners.
- **Verification:** `pnpm --filter @tallyline/web typecheck`, `pnpm --filter @tallyline/web test`, `pnpm lint:design`, and Playwright `design-gate.spec.ts` + Follow/Board/Issues E2E specs pass.

### U7. Precision Techno-Deco Data Visualizations & Roadmap Timelines

- **Goal:** Restyle the custom SVG chart engine, Insights/Usage dashboards, and Roadmap Gantt + Pulse bands with Art Deco hairline grids, gold-first series palettes, stepped milestone diamonds, and frosted hover tooltips.
- **Requirements:** R5, R6, R11, R15
- **Dependencies:** U5
- **Files:**
  - Modify: `apps/web/components/{svg-chart,insights-charts,usage-charts,roadmap-client,roadmap-pulse}.tsx`
  - Modify: `apps/web/lib/chart-geometry.ts`
  - Modify tests: `apps/web/components/insights-charts.test.tsx`, `apps/web/lib/chart-geometry.test.ts`
- **Approach:**
  1. Update `svg-chart.tsx` token series mapping so primary data renders in champagne/antique gold (`accent`), secondary series in crisp silver/stone (`ink-muted`, `ink-subtle`, `lining-strong`), status overlays in copper-tangerine/emerald/urgent, gridlines in crisp `--sl-lining-faint` dashed/hairline ticks, axis labels in `JetBrains Mono` `tabular-nums`, and keyboard/pointer hover tooltips in `sl-glass-popover`.
  2. Redesign `insights-charts.tsx` and `usage-charts.tsx` `Stat` and `Panel` containers with single-element Art Deco corner-accent hairlines, `Syne Variable` KPI numerals (`tabular-nums`), and crisp chart/table segmented toggles.
  3. Redesign `roadmap-client.tsx` and `roadmap-pulse.tsx` Gantt bars and milestone diamonds with non-gold status styling per R6 (`started` mapped to `status-healthy` emerald / silver rather than gold `accent`), translucent sticky month-axis header (`sl-glass-chrome`), and `.ship-in`/`.chip-pop` transitions strictly on `--ease-standard` within the motion budget.
- **Patterns to follow:** Zero-dependency SVG geometry in `apps/web/lib/chart-geometry.ts`, accessible table fallback toggle in `insights-charts.tsx`.
- **Test scenarios:**
  - `insights-charts.test.tsx` and `chart-geometry.test.ts` pass with updated token classes and tabular numeric formatting.
  - Keyboard arrow stepping across `SvgChart` data points displays the frosted `sl-glass-popover` tooltip with WCAG AA contrast in both dark and light modes.
  - Chart-to-table view toggle renders accessible `<Table>` rows with `tabular-nums` alignment and zero overflow at `390px` and `1440px`.
- **Verification:** `pnpm --filter @tallyline/web test`, `pnpm lint:design`, and `a11y.spec.ts` on `/insights`, `/roadmap`, and `/settings/usage` pass.

### U8. Auth, Settings, Appearance Builder & Legal Surfaces

- **Goal:** Redesign authentication screens, the custom OKLCH Appearance builder, settings panels, and legal trust pages with architectural Art Deco glass framing while preserving `/login` zero-CLS stability and legacy custom-cookie compatibility.
- **Requirements:** R4, R8, R9, R15, R16, R20
- **Dependencies:** U5
- **Files:**
  - Modify: `apps/web/app/(auth)/login/page.tsx`, `apps/web/app/(auth)/layout.tsx`, `apps/web/components/account/{auth-card,account-settings,workspace-settings,linked-identities,profile-forms,ui}.tsx`, `apps/web/components/{workspace-chooser,auth-route-states}.tsx`
  - Modify: `apps/web/app/(app)/settings/layout.tsx`, `apps/web/components/appearance-settings.tsx`, `apps/web/components/settings/{settings-nav,settings-header,settings-overview,settings-skeleton,agents-panel,ai-provider-panel,connect-agent-steps,pairing-panel,tokens-panel,secrets-key-callout,ui}.tsx`
  - Modify: `apps/web/app/(legal)/layout.tsx`, `apps/web/components/{legal-doc,legal-links}.tsx`
  - Modify tests: `apps/web/components/account/profile-forms.test.tsx`, `apps/web/components/settings/secrets-key-callout.test.tsx`
- **Approach:**
  1. Redesign `AuthCard` (`sl-glass-overlay` floating card centered over an obsidian/alabaster ambient stage with `sl-ambient-bloom`, single-element stepped Art Deco gold top rule, `TallyMark`, and single-line fixed-height `<h1>`).
  2. Update `apps/web/app/(auth)/login/page.tsx` (which renders its own split layout without `AuthCard`): lock its inline `<h1>` to a single-line fixed height so the primary submit button `boundingBox()` is pixel-identical across font swap (`landing.spec.ts` / KTD8), pair the right showcase aside with the recaptured obsidian/gold review screenshot inside a frosted Deco frame, and keep the Apple HIG inverted Sign-in-with-Apple button compliant (`bg-ink text-surface-1`).
  3. Upgrade `AppearanceSettings` (`appearance-settings.tsx`) to preview both matte surface contrast AND a live translucent glass-chrome strip + gold hairline preview driven by `generateCustom()` and `contrastRatio()`, so users tuning OKLCH sliders immediately see how their custom palette renders on glass and matte tiers.
  4. Restyle `SettingsNav` (sticky architectural rail with gold active bar), `SettingsHeader`, `SecretReveal` (single-element copper-tangerine attention stepped frame), `PairingPanel`, `TokensPanel`, and `LegalDoc` (`72ch` editorial reading column with `Syne Variable` section headings and refined copper-tangerine draft notice).
- **Patterns to follow:** `apps/web/lib/appearance-client.ts` `--sl-*` style lifecycle, Apple HIG contrast on `/login`, `secrets-key-callout.test.tsx` accessibility roles.
- **Test scenarios:**
  - Covers AE2. Switching between Custom OKLCH sliders and `dark`/`light`/`hc-dark` presets updates both matte and glass previews live and clears 100% of inline `--sl-*` styles from `<html>` when returning to a preset.
  - Covers AE6. `/login` primary submit button `boundingBox()` is pixel-identical before and after `networkidle` at `1440x900` and `390x844`.
  - `profile-forms.test.tsx` and `secrets-key-callout.test.tsx` pass with updated control classes and intact ARIA alert roles.
- **Verification:** `pnpm --filter @tallyline/web test`, `pnpm lint:design`, and Playwright `landing.spec.ts` (`/login` stability) + `theme-toggle.spec.ts` pass.

### U9. Marketing Landing Page & Interactive macOS Deco-Glass Hero

- **Goal:** Craft a flagship Art Deco Gold + Techno Glassmorphism + macOS marketing experience on `/` with an upgraded interactive `LiveBoardDemo` window, stepped architectural sections, asymmetric Bento feature showcase, and strict preservation of landing SSR and copy contracts.
- **Requirements:** R8, R9, R11, R16, R18, R20
- **Dependencies:** U3, U4
- **Files:**
  - Modify: `apps/web/app/(home)/page.tsx`, `apps/web/components/landing/{landing,live-board-demo,copy-command,reveal}.tsx`
  - Verify against: `apps/web/components/landing/copy.test.ts`, `apps/web/lib/public-assets.test.ts`
- **Approach:**
  1. Redesign the landing header as a floating/sticky macOS frosted glass bar (`sl-glass-chrome`, `1px` `--sl-gold-hairline`, `TallyMark` + `Syne Variable` wordmark, crisp underlined/high-contrast nav links) and add `scroll-mt-14` to every anchor section (`#jobs`, `#connect`, `#self-host`, `#faq`, `#pricing`) per R18.
  2. Compose the flagship hero: warm obsidian canvas with `sl-ambient-bloom` architectural atmosphere, crisp tight-tracked `Syne Variable` headline, sharp product copy (strictly preserving `copy.ts` and `copy.test.ts` — zero instances of the word "AI", zero raw `<button>` tags in `landing.tsx`, using `ButtonLink`/anchors), gilded `CopyCommand` CLI capsule (`JetBrains Mono`), and a redesigned `LiveBoardDemo` framed as an authentic macOS translucent obsidian-glass window (precision traffic-light dots in muted gold/bronze/stone, frosted titlebar with interactive Board / Repo Sync / Review Queue segmented tabs, crisp matte inner board rows with non-gold status dots per R6, color/border-only auto-advance transitions never dipping `opacity < 1`, preserving `data-hero="static"` on SSR transitioning to `"live"` on mount and `canvases: 0`).
  3. Replace generic symmetrical feature bands with stepped Art Deco gold hairlines, an asymmetric Bento capability layout collapsing cleanly to single-column (`w-full px-4`) below `768px`, refreshed `<picture>` gallery frames displaying the recaptured dark/light product screenshots, technical MCP/CLI code plates, and a 4-tier pricing layout highlighting the recommended tier with a single-element stepped gold bezel (preserving exact pricing data and `PRICING.plans.map` asserted by `copy.test.ts`).
  4. Keep `reveal.tsx` GPU-safe (`transform`/`opacity` only, respecting `prefers-reduced-motion` and the `motion-budget` gate) with zero external JS libraries.
- **Patterns to follow:** `apps/web/components/landing/copy.test.ts` source assertions, `apps/web/components/landing/live-board-demo.tsx` `data-hero` hydration contract.
- **Test scenarios:**
  - Covers AE6. SSR HTML for `/` contains `data-hero="static"`, mounts to `data-hero="live"` (`"static"` under `prefers-reduced-motion: reduce`), renders `0` `<canvas>` elements, and emits zero React hydration warnings.
  - `apps/web/components/landing/copy.test.ts` passes with zero occurrences of `\bAI\b`, zero raw `<button>` elements in `landing.tsx`, and intact pricing/CTA copy.
  - Clicking `#jobs`, `#connect`, `#self-host`, `#faq`, and `#pricing` anchors scrolls each section heading clear below the sticky frosted header.
  - Responsive layout at `375px`/`390px` collapses Bento grids cleanly to single-column with zero horizontal overflow (`probeOverflow`).
- **Verification:** `pnpm --filter @tallyline/web test`, `pnpm lint:design`, and Playwright `landing.spec.ts` + `a11y.spec.ts` pass.

### U10. Brand Assets, Static Exports, Landing Screenshots & Cross-Platform Verification

- **Goal:** Eliminate all legacy pre-Dispatch navy/azure web brand artifacts by driving `tools/brand/export.mjs` from `tokens.json`, regenerating all SVG/PNG/favicon/OG assets, recapturing `1280x800` `.webp` landing screenshots, expanding `a11y.spec.ts` to cover `hc-dark`, regenerating `docs/design/v1/audit.md`, and running the full cross-platform verification gate.
- **Requirements:** R19, R20
- **Dependencies:** U6, U7, U8, U9
- **Files:**
  - Modify: `tools/brand/export.mjs`, `tools/brand/verify.mjs`, `tools/e2e/scripts/landing-shots.mjs`, `assets/brand/{mark,mark-dark,mark-small,mark-small-dark,lockup,lockup-dark,icon,glint,social-card,preview-sheet,status-glyphs}.svg`, `assets/brand/README.md`
  - Regenerate: `apps/web/app/{icon.svg,favicon.ico,apple-icon.png,opengraph-image.png,twitter-image.png}`, `apps/web/public/brand/{glint.svg,mark-dark.svg,mark-small-dark.svg,icon-192.png,icon-512.png,marks/tallyline.svg}`
  - Recapture: `apps/web/public/landing/{issue,list,review}-{dark,light}.webp`
  - Modify: `tools/e2e/tests/a11y.spec.ts` (add targeted `hc-dark` sweep on `/`, `/login`, `/issues`, `/board`, `/projects/:project`, `/settings/appearance`)
  - Regenerate: `docs/design/v1/audit.md`
- **Approach:**
  1. Refactor `tools/brand/export.mjs` per KTD10 to import `packages/silver-lining/tokens.json` instead of hardcoded navy/azure hexes, add a `magick` fallback when `resvg` is absent from PATH, and copy updated SVGs into `apps/web/app/icon.svg` and `apps/web/public/brand/`.
  2. Update `assets/brand/*.svg` strokes and fills to the new obsidian/alabaster/gold/copper-tangerine tokens while preserving the `mark.svg` path `d` geometry (`MARK_HASH`); extend `tools/brand/verify.mjs` to fail on legacy hex strings (`#3ea1f7`, `#0b66cc`, `#339fee`, `#10141b`, `#0a0c10`), then run `node tools/brand/export.mjs && node tools/brand/verify.mjs`.
  3. Update `tools/e2e/scripts/landing-shots.mjs` to await `document.fonts.ready` and emit `1280x800` `.webp` screenshots (via `magick`/`cwebp`), seed the demo workspace (`seed-demo.mjs`), and recapture all six `apps/web/public/landing/{issue,list,review}-{dark,light}.webp` images against the built web app.
  4. Add a targeted `hc-dark` axe sweep to `tools/e2e/tests/a11y.spec.ts`, regenerate `docs/design/v1/audit.md` via `pnpm --filter @tallyline/design-audit audit:md > docs/design/v1/audit.md`, and execute the full Verification Contract plus visual screenshot inspection across `1440x900` and `390x844` in dark, light, and `hc-dark`.
- **Patterns to follow:** `tools/brand/verify.mjs` hash verification, `apps/web/lib/public-assets.test.ts` asset presence check, `tools/e2e/scripts/landing-shots.mjs` capture workflow.
- **Test scenarios:**
  - `node tools/brand/verify.mjs` passes with intact `MARK_HASH` and zero legacy `#3ea1f7` / `#0b66cc` / `#339fee` / `#10141b` / `#0a0c10` hex strings remaining in `assets/brand/` or `apps/web/public/brand/`.
  - `apps/web/app/manifest.test.ts` and `apps/web/lib/public-assets.test.ts` pass with all regenerated icons and six `1280x800` `.webp` landing screenshots present.
  - `tools/e2e/tests/a11y.spec.ts` passes with zero WCAG 2.2 AA violations across `dark`, `light`, and the new targeted `hc-dark` sweep at `1440x900` and `390x844`.
- **Verification:** Full Verification Contract table below passes at zero tolerance, plus visual review of captured dark/light/hc-dark screenshots on desktop and mobile.

---

## Verification Contract

| Gate | Exact Command | Pass Criterion |
|---|---|---|
| Token & Parity Generation | `pnpm --filter @tallyline/silver-lining generate && pnpm test:token-parity` | All 5 generated files (including Swift) match SHA-256 with zero drift |
| WCAG Contrast Audit | `pnpm test:contrast` | 183/183 opaque pairs + all worst-case `glass-chrome` / `glass-overlay` / `accent-soft` composite pairs pass; gold vs. attention hue delta `>=35°` |
| Zero-Tolerance Design Lint | `pnpm lint:design` | 0 ESLint and 0 PostCSS violations across `apps/web` and `packages/silver-lining/src/react` |
| Monorepo Typecheck, Lint & Build | `pnpm turbo run typecheck lint build` | 0 TS errors, 0 ESLint warnings, clean Next.js production build |
| Unit & Contract Tests | `DATABASE_URL=... JWT_SECRET=... pnpm turbo run test --filter='!@tallyline/e2e' --concurrency=1` | `design-md.test.ts`, `generator.test.ts`, `lint-rules.test.ts`, React kit tests, `audit.test.ts`, `copy.test.ts`, `theme-tokens.test.ts`, `appearance.test.ts`, `public-assets.test.ts` all green |
| JS Bundle Budget | `node tools/e2e/scripts/bundle-budget.mjs` | Initial shared JS `<= 200 kB` gz; total chunks `<= 750 kB` gz |
| Brand Asset Verification | `node tools/brand/verify.mjs` | `MARK_HASH` valid; zero missing raster exports; zero legacy azure/navy hexes |
| Design Audit Doc Sync | `pnpm --filter @tallyline/design-audit audit:md > docs/design/v1/audit.md && pnpm --filter @tallyline/design-audit test` | 0 raw controls, 0 missing `loading.tsx`/`error.tsx`, `docs/design/v1/audit.md` synced |
| Playwright Design Gate | `pnpm --filter @tallyline/e2e test -- --project design-gate` | 0 overflow, 0 clipping, new variable fonts loaded, `data-sl-control` intact, desktop row height `<=40px`, 0 `axe` WCAG 2.2 AA violations |
| Full E2E + A11y | `pnpm --filter @tallyline/e2e test` | `landing.spec.ts`, `sidebar.spec.ts`, `theme-toggle.spec.ts`, `scale-tokens.spec.ts`, and `a11y.spec.ts` (dark + light + `hc-dark`) all pass |
| Web Vitals Perf Gate | Seed `tallyline_perf` via `apps/api/scripts/seed.ts`, boot prod `next start`, run `perf.spec.ts` | Non-skipped run passes `LCP < 1.5s`, `INP < 200ms`, `CLS < 0.05` on 10k-issue workspace |
| iOS Core Token Parity | `cd apps/ios && TALLYLINE_CORE_ONLY=1 swift test` | `SilverLiningTokenTests`, `ContrastTests`, `SourceLintTests`, and `FontRegistrationTests` all pass |

---

## Definition of Done

- **Contract & Parity Complete:** `DESIGN.md` (`2.0.0`), `docs/design/CHANGELOG.md`, `docs/design/silver-lining.md`, and all five generated token outputs (`silver-lining.css`, `theme.generated.css`, `tokens.json`, `src/tokens.generated.ts`, `SilverLiningTokens.generated.swift`) are regenerated, committed, and drift-free.
- **Visual System Complete Across All Web Surfaces:** Every unit `U1`–`U10` is implemented with Art Deco Gold + Techno Glassmorphism + macOS vibrancy on chrome/overlays (`M2`/`M3`), crisp matte legibility on operational lists/boards (`M1`), self-hosted `Syne Variable` + `Plus Jakarta Sans Variable` + `JetBrains Mono Variable` typography, and deterministic `prefers-reduced-transparency` / `prefers-reduced-motion` / `forced-colors` fallbacks.
- **Zero-Tolerance Quality Gates Green:** Every command in the Verification Contract passes with zero skipped assertions, zero `eslint-disable` workarounds, zero `axe-core` WCAG 2.2 AA violations across dark/light/`hc-dark`, and bundle budgets inside `200 kB` / `750 kB` gz.
- **Visual Proof Verified:** Desktop (`1440x900`) and mobile (`390x844`) screenshots across `/`, `/login`, `/projects/:id` (Follow), `/issues`, `/board`, `/review`, `/insights`, and `/settings/appearance` in dark, light, and `hc-dark` modes are visually inspected against the visual thesis and the six `/public/landing/*.webp` assets are updated.
- **Clean Diff & Cleanup:** All legacy pre-Dispatch brand hexes are replaced in active assets, `docs/design/v1/audit.md` matches the final route tree, and all dead-end prototypes, unused CSS classes, or abandoned experiments from implementation are deleted before merge.
