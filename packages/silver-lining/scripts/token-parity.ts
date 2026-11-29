// pnpm test:token-parity - hashes of every generated output (CSS, Tailwind theme, tokens.json,
// TS tokens and Swift) must equal the checked-in files, and each failure names the drifted
// file. The CSS must also equal the vendored open-computer copy (docs/design/silver-lining.md
// section 13/14).
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCss } from "../src/emit.ts";
import { driftedFiles, sha256 } from "../src/parity.ts";

const here = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const repoRoot = resolve(here("."), "../..");

// Default vendored path; open-computer's sync script drops its copy here, or
// point OPEN_COMPUTER_SILVER_LINING_CSS at open-computer's checkout.
const vendoredPath = resolve(
  process.env.OPEN_COMPUTER_SILVER_LINING_CSS ?? `${repoRoot}/vendor/open-computer/silver-lining.css`,
);
const require = process.env.PARITY_REQUIRE_VENDORED === "1";

let failed = false;
const drifted = driftedFiles((rel) => {
  const path = resolve(repoRoot, rel);
  return existsSync(path) ? readFileSync(path) : undefined;
});
for (const d of drifted) {
  console.error(`FAIL: ${d.rel} is stale (checked-in ${d.checkedIn}, generated ${d.generated}); run \`pnpm --filter @tallyline/silver-lining generate\``);
}
if (drifted.length > 0) failed = true;
else console.log("token parity: css, tailwind theme, tokens.json, tokens.generated.ts and swift match their generators");
if (existsSync(vendoredPath)) {
  const vendored = sha256(readFileSync(vendoredPath));
  console.log(`vendored       sha256 ${vendored}  (${vendoredPath})`);
  if (vendored !== sha256(buildCss())) {
    console.error("FAIL: open-computer's vendored silver-lining.css differs from Tallyline's build output; re-run the sync script");
    failed = true;
  }
} else if (require) {
  console.error(`FAIL: no vendored copy at ${vendoredPath} (PARITY_REQUIRE_VENDORED=1)`);
  failed = true;
} else {
  console.log(`vendored       none at ${vendoredPath}: open-computer parity NOT checked (set PARITY_REQUIRE_VENDORED=1 to require it)`);
}
process.exit(failed ? 1 : 0);
