import { createHash } from "node:crypto";
import { buildCss, buildJson, buildSwift, buildThemeCss, buildTs } from "./emit.ts";

export interface GeneratedFile {
  /** Repo-relative path of the checked-in file. */
  rel: string;
  build: () => string;
}

export const GENERATED_FILES: readonly GeneratedFile[] = [
  { rel: "packages/silver-lining/silver-lining.css", build: () => buildCss() },
  { rel: "packages/silver-lining/theme.generated.css", build: buildThemeCss },
  { rel: "packages/silver-lining/tokens.json", build: () => buildJson() },
  { rel: "packages/silver-lining/src/tokens.generated.ts", build: () => buildTs() },
  { rel: "apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift", build: () => buildSwift() },
];

export const sha256 = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex");

export interface ParityEntry {
  rel: string;
  generated: string;
  checkedIn: string;
}

/**
 * Compares each generated output with its checked-in copy by hash. `read`
 * returns the checked-in contents, or undefined when the file is missing
 * (reported as "missing", which never matches). Returns every drifted file.
 */
export function driftedFiles(
  read: (rel: string) => string | Buffer | undefined,
  files: readonly GeneratedFile[] = GENERATED_FILES,
): ParityEntry[] {
  const drifted: ParityEntry[] = [];
  for (const { rel, build } of files) {
    const contents = read(rel);
    const checkedIn = contents === undefined ? "missing" : sha256(contents);
    const generated = sha256(build());
    if (generated !== checkedIn) drifted.push({ rel, generated, checkedIn });
  }
  return drifted;
}
