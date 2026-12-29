# tallyline brand assets

The decided brand is the tally-strike mark: four upright strokes struck through
by one champagne-gold line, with the "tallyline" lockup. Colors come from
`packages/silver-lining/tokens.json` and follow the Art Deco Gold direction.

All files are hand-written SVG. No raster sources, no stock icons, no generated imagery.
PNG files in `preview/` are renders (`resvg` or ImageMagick `magick`) for review only.

| File | Use |
|---|---|
| `mark.svg` / `mark-dark.svg` | The mark at 24 px and up (light / dark backgrounds) |
| `mark-small.svg` / `mark-small-dark.svg` | 16 px optimized variant, used for <= 20 px |
| `icon.svg` | Favicon with a `prefers-color-scheme` swap |
| `lockup.svg` / `lockup-dark.svg` | Mark plus "tallyline" wordmark as paths |
| `glint.svg` | The agent-provenance star on its own (spec in `DESIGN.md`; not a logo) |
| `status-glyphs.svg` | Urgent / attention / healthy / neutral, shape plus colour |
| `social-card.svg` | 1280 x 640 GitHub social preview, lockup on the obsidian canvas |
| `preview-sheet.svg` | Legibility sheet: mark at 160, 32 and 16 px, light and dark |

## Raster exports

`node tools/brand/export.mjs` reads the token file, writes the favicon,
apple-touch icon, Open Graph and Twitter images into `apps/web/app/` (Next file
conventions, so they are wired into page metadata), and writes the 192 / 512 PNG
icons plus the dark/glint SVGs and app mark into `apps/web/public/brand/`.
It uses `resvg` when present and otherwise renders through Chromium (Playwright);
`magick` only packs the multi-size favicon.ico.

`node tools/brand/verify.mjs` asserts the exports exist at the right sizes, that
the mark geometry hash is unchanged, and that no retired navy/azure hex values
remain in the active brand assets.

## Colour

Brand color values are copied from the generated tokens in
`packages/silver-lining/tokens.json`:

| Role | Dark | Light |
|---|---|---|
| Canvas | `#0a0806` | `#f7f5f0` |
| Surface | `#110e0a` | `#ffffff` |
| Stroke / ink | `#e6e4e0` | `#25231e` |
| Accent strike | `#dfb856` | `#876002` |
| Lining | `#46423b` | `#b6aea2` |

Status colors use the separate status tokens: urgent `#f26b6b`, attention
copper-tangerine `#f97316`, healthy `#22c58b`, neutral `#9ea3ad` on dark.
Gold is never a status color.
