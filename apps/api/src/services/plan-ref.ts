/** The external id a plan import stores for one unit: `repo:path:unit`. */
export function planRefId(repo: string, path: string, unitId: string): string {
  return `${repo}:${path}:${unitId}`;
}

/** Prefix shared by every unit ref of one plan file. */
export const planRefPrefix = (repo: string, path: string) => `${repo}:${path}:`;

/** Inverse of planRefId: the repo has no colon and neither has a unit id, the path may. */
export function parsePlanRefId(externalId: string): { repo: string; path: string; unitId: string } | null {
  const first = externalId.indexOf(":");
  const last = externalId.lastIndexOf(":");
  if (first <= 0 || last <= first) return null;
  return { repo: externalId.slice(0, first), path: externalId.slice(first + 1, last), unitId: externalId.slice(last + 1) };
}

/** True when the ref decodes to exactly this repo and path; the prefix alone also matches `a.md:copy.md`. */
export function isPlanRefOfPath(externalId: string, repo: string, path: string): boolean {
  const parsed = parsePlanRefId(externalId);
  return parsed !== null && parsed.repo === repo && parsed.path === path;
}
