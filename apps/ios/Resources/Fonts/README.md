# Bundled fonts

Both families are licensed under the SIL Open Font License 1.1. The licence texts ship next to the font files and inside the app bundle. The files are the unmodified upstream releases.

| Family | Files | Upstream |
|---|---|---|
| Atkinson Hyperlegible Next (UI face) | `AtkinsonHyperlegibleNext-{Regular,Medium,SemiBold}.ttf`, `AtkinsonHyperlegibleNext-OFL.txt` | https://github.com/googlefonts/atkinson-hyperlegible-next (`fonts/ttf`, `OFL.txt`) |
| Commit Mono (data face) | `CommitMono-Regular.ttf` (the 400 weight, ttfautohint build), `CommitMono-OFL.txt` | https://github.com/eigilnikolajsen/commit-mono, release v1.143 (`ttfautohint/CommitMono-400-Regular.ttf`, `license.txt`) |

`BrandFonts` in `TallylineCore/BrandFonts.swift` lists every face. `FontRegistrationTests` checks that each file exists, carries its PostScript name, and is listed in `Info.plist`, the widget `Info.plist`, `project.yml` (app and widget) and `xtool.yml`. Add a weight by adding the file, one `BrandFonts` entry and those five listings.
