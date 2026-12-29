import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { REDIRECT_ONLY, SCREENS } from "../e2e/lib/screens.ts";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type AuditReport,
  auditIos,
  auditWeb,
  countIosFile,
  countRawControls,
  countWebRules,
  iosOwner,
  isStaticSource,
  maskSource,
  routeOf,
  runAudit,
  swiftViewNames,
  webOwner,
} from "./audit.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..");
const temps: string[] = [];

function fixtureRoot(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "design-audit-"));
  temps.push(root);
  for (const [rel, text] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return root;
}

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("raw control counting", () => {
  it("counts only the JSX button, not a string or a comment", () => {
    const src = [
      "// <button> in a line comment",
      "/* <button> in a block comment */",
      'const doc = "use <button> sparingly";',
      "const tpl = `<button>${x}</button>`;",
      "export const A = () => <button type=\"button\">Go</button>;",
    ].join("\n");
    expect(countRawControls(src).button).toBe(1);
  });

  it("is not derailed by an apostrophe in JSX text", () => {
    const src = ["export const A = () => (", "  <p>don't stop</p>", ");", "export const B = () => <input />;"].join("\n");
    expect(countRawControls(src).input).toBe(1);
  });

  it("counts a control that shares a line with an apostrophe or a URL in JSX text", () => {
    expect(countRawControls("<p>Don't <button className=\"x\">Go</button></p>").button).toBe(1);
    expect(countRawControls("<p>see http://x.test <button>Go</button></p>").button).toBe(1);
  });

  it("skips a kit-marked control and a hidden input, as the kit-controls-only rule does", () => {
    const src = [
      '<button data-sl-control="row" className="x" onClick={() => go()}>Row</button>',
      '<input type="hidden" name="id" value="1" />',
      "<button className=\"y\">Raw</button>",
    ].join("\n");
    const c = countRawControls(src);
    expect(c.button).toBe(1);
    expect(c.inlineButtonClass).toBe(1);
    expect(c.input).toBe(0);
  });

  it("counts select and textarea and ignores look-alike tags", () => {
    const src = "<><select /><textarea /><Button /><buttonGroup /><inputs /></>";
    const c = countRawControls(src);
    expect(c).toMatchObject({ button: 0, input: 0, select: 1, textarea: 1 });
  });

  it("flags a raw button with an inline className, including a multi-line tag", () => {
    const src = ["<button", '  onClick={() => go(a > b)}', '  className="rounded bg-blue-500"', ">", "  Go", "</button>", "<button type=\"submit\">Ok</button>"].join("\n");
    const c = countRawControls(src);
    expect(c.button).toBe(2);
    expect(c.inlineButtonClass).toBe(1);
  });

  it("keeps offsets when masking", () => {
    const src = 'a "b" // c\n/* d */ e';
    const masked = maskSource(src, "ts");
    expect(masked.code).toHaveLength(src.length);
    expect(masked.noComments).toHaveLength(src.length);
    expect(masked.noComments).toContain('"b"');
    expect(masked.code).not.toContain('"b"');
  });
});

describe("web rule counting", () => {
  it("counts shadowed rounded cards, purple gradients, bounce and tables", () => {
    const src = [
      '<div className="rounded-xl border shadow-md">a</div>',
      '<div className="rounded-md border">b</div>',
      '<div className="rounded-xl shadow-none">c</div>',
      '<div className="rounded-2xl shadow-glass">x</div>',
      '<div className="rounded-xl shadow-overlay">x</div>',
      '<div className="rounded-xl shadow-lift">x</div>',
      '<div className="rounded-xl shadow-tooltip">x</div>',
      '<div className="bg-gradient-to-r from-indigo-500 to-purple-600" />',
      '<span className="animate-bounce" />',
      "<table><tbody /></table>",
    ].join("\n");
    expect(countWebRules(src)).toMatchObject({ cardShadows: 1, purpleGradients: 1, bounceMotion: 1, tables: 1, tabularNums: 0 });
  });
});

describe("web audit", () => {
  const files = {
    "apps/web/app/layout.tsx": "export default function L() { return null; }",
    "apps/web/app/page.tsx": "export default function Home() { return <main />; }",
    "apps/web/app/(app)/error.tsx": "export default function E() { return null; }",
    "apps/web/app/(app)/board/page.tsx": 'import { Col } from "@/components/col"; export default function P() { return <Col />; }',
    "apps/web/app/(app)/board/loading.tsx": "export default function L() { return null; }",
    "apps/web/app/(app)/board/error.tsx": "export default function E() { return null; }",
    "apps/web/app/(app)/triage/page.tsx":
      "export default async function P() { await load(); return <button className=\"x\">t</button>; }",
    "apps/web/app/(app)/mystery/page.tsx": "export default function P() { return null; }",
    "apps/web/components/col.tsx": "export function Col() { return <input />; }",
  };

  it("reports a route without error.tsx as missing and names the covering ancestor", () => {
    const web = auditWeb(fixtureRoot(files));
    const board = web.pages.find((p) => p.route === "/board");
    const triage = web.pages.find((p) => p.route === "/triage");
    expect(board).toMatchObject({ loading: "own", error: "own" });
    expect(triage).toMatchObject({ loading: "missing", error: "missing", errorInheritedFrom: "(app)", loadingInheritedFrom: null });
    expect(triage?.violations).toContain("rule 2: no own error.tsx");
    const root = web.pages.find((p) => p.route === "/");
    expect(root).toMatchObject({ loading: "static", error: "static", static: true });
  });

  it("exempts a static page and adds no rule 2 violation", () => {
    const web = auditWeb(
      fixtureRoot({
        "apps/web/app/layout.tsx": "export default function L() { return null; }",
        "apps/web/app/(legal)/terms/page.tsx":
          'import { Doc } from "@/components/doc"; export default function P() { return <Doc />; }',
        "apps/web/components/doc.tsx": "export function Doc() { return <article>terms</article>; }",
      }),
    );
    const terms = web.pages.find((p) => p.route === "/terms");
    expect(terms).toMatchObject({ static: true, loading: "static", error: "static" });
    expect(terms?.violations).toEqual([]);
    expect(web.totals).toMatchObject({ missingLoading: 0, missingError: 0, staticPages: 1 });
  });

  it("does not exempt an async default export, an await or a fetch in a reached module", () => {
    const web = auditWeb(
      fixtureRoot({
        "apps/web/app/layout.tsx": "export default function L() { return null; }",
        "apps/web/app/(legal)/status/page.tsx":
          "export default async function P() { return <main />; }",
        "apps/web/app/(legal)/reached/page.tsx":
          'import { load } from "@/lib/load"; export default function P() { return <main>{String(load)}</main>; }',
        "apps/web/lib/load.ts": "export async function load() { return await Promise.resolve(1); }",
        "apps/web/app/(legal)/client/page.tsx":
          '"use client"; export default function P() { fetch("/api/x"); return <main />; }',
        "apps/web/app/(legal)/hook/page.tsx":
          'import { useQuery } from "@tanstack/react-query"; export default function P() { useQuery({}); return <main />; }',
      }),
    );
    for (const route of ["/status", "/reached", "/client", "/hook"]) {
      const row = web.pages.find((p) => p.route === route);
      expect(row, route).toMatchObject({ static: false, loading: "missing", error: "missing" });
      expect(row?.violations, route).toEqual(["rule 2: no own loading.tsx", "rule 2: no own error.tsx"]);
    }
    expect(web.totals).toMatchObject({ missingLoading: 4, missingError: 4, staticPages: 0 });
  });

  it("does not exempt an import-only data package, a promise chain or a request-scoped read", () => {
    const web = auditWeb(
      fixtureRoot({
        "apps/web/app/layout.tsx": "export default function L() { return null; }",
        "apps/web/app/(legal)/axios/page.tsx": 'import axios from "axios"; export default function P() { return <main>{String(axios)}</main>; }',
        "apps/web/app/(legal)/chain/page.tsx": "export default function P() { load.then(() => 1); return <main />; }",
        "apps/web/app/(legal)/pkg/page.tsx": 'import { x } from "@tallyline/api-client"; export default function P() { return <main>{x}</main>; }',
        "apps/web/app/(legal)/transitive/page.tsx":
          'import { A } from "@/components/a"; export default function P() { return <A />; }',
        "apps/web/components/a.tsx": 'import { get } from "@/lib/get"; export function A() { return <p>{String(get)}</p>; }',
        "apps/web/lib/get.ts": "export const get = async () => { await Promise.resolve(); };",
      }),
    );
    for (const route of ["/axios", "/chain", "/pkg", "/transitive"]) {
      expect(web.pages.find((p) => p.route === route), route).toMatchObject({ static: false, loading: "missing", error: "missing" });
    }
  });

  it("treats kit and type imports as static but request primitives as dynamic", () => {
    expect(isStaticSource('import { Button } from "@tallyline/silver-lining/react"; import type { T } from "@tallyline/types"; export default function P() { return <Button />; }')).toBe(true);
    expect(isStaticSource('import { redirect } from "next/navigation"; export default function P() { redirect("/x"); }')).toBe(true);
    for (const src of [
      "export function P() { const m = import('./x'); return null; }",
      "export function P() { return Promise.all([]); }",
      "export function P() { const [, a] = useActionState(f, null); return null; }",
      "export function P() { const [, a] = useFormState(f, null); return null; }",
      "export function P() { const [, a] = useTransition(); return null; }",
      "export function P() { cookies(); return null; }",
      "export function P() { headers(); return null; }",
      'import { cookies as c } from "next/headers"; export function P() { return null; }',
      "export function P({ searchParams }: { searchParams: unknown }) { return null; }",
    ]) {
      expect(isStaticSource(src), src).toBe(false);
    }
  });

  it("keeps a redirect-only page static under a fetching layout", () => {
    const web = auditWeb(
      fixtureRoot({
        "apps/web/app/layout.tsx": "export default function L() { return null; }",
        "apps/web/app/(app)/layout.tsx": "export default async function L() { await load(); return null; }",
        "apps/web/app/(app)/projects/page.tsx": 'import { redirect } from "next/navigation"; export default function P() { redirect("/overview"); }',
      }),
    );
    expect(web.pages.find((p) => p.route === "/projects")).toMatchObject({ static: true });
  });

  it("reports own for a static page that ships its own loading.tsx", () => {
    const web = auditWeb(
      fixtureRoot({
        "apps/web/app/layout.tsx": "export default function L() { return null; }",
        "apps/web/app/(legal)/privacy/page.tsx": "export default function P() { return <article />; }",
        "apps/web/app/(legal)/privacy/loading.tsx": "export default function L() { return null; }",
      }),
    );
    expect(web.pages.find((p) => p.route === "/privacy")).toMatchObject({ static: true, loading: "own", error: "static" });
  });

  it("does not exempt a static page under a fetching layout", () => {
    const web = auditWeb(
      fixtureRoot({
        "apps/web/app/layout.tsx": "export default function L() { return null; }",
        "apps/web/app/(legal)/layout.tsx": "export default async function L() { await load(); return null; }",
        "apps/web/app/(legal)/terms/page.tsx": "export default function P() { return <article />; }",
      }),
    );
    expect(web.pages.find((p) => p.route === "/terms")).toMatchObject({ static: false, loading: "missing", error: "missing" });
  });

  it("ignores await and fetch that only appear in comments or strings", () => {
    expect(isStaticSource('// await fetch(x)\nexport default function P() { return <p>{"await fetch("}</p>; }')).toBe(true);
    expect(isStaticSource("export default async function P() { return null; }")).toBe(false);
    expect(isStaticSource("export function P() { useEffect(() => {}, []); return null; }")).toBe(false);
  });

  it("follows local imports for controls", () => {
    const web = auditWeb(fixtureRoot(files));
    expect(web.pages.find((p) => p.route === "/board")?.controls.input).toBe(1);
    expect(web.pages.find((p) => p.route === "/triage")?.controls).toMatchObject({ button: 1, inlineButtonClass: 1 });
  });

  it("leaves unmapped routes unowned instead of guessing", () => {
    const web = auditWeb(fixtureRoot(files));
    expect(web.pages.find((p) => p.route === "/mystery")?.owner).toBeNull();
  });

  it("maps routes to owning units by the plan file lists", () => {
    expect(webOwner("(app)/overview/page.tsx")).toBe("U8");
    expect(webOwner("(app)/projects/[id]/page.tsx")).toBe("U8");
    expect(webOwner("(app)/issues/[key]/page.tsx")).toBe("U9");
    expect(webOwner("(app)/settings/ai/page.tsx")).toBe("U10");
    expect(webOwner("(auth)/login/page.tsx")).toBe("U10");
    expect(webOwner("(legal)/terms/page.tsx")).toBe("U10");
    expect(webOwner("page.tsx")).toBe("U10");
    expect(routeOf("(app)/issues/[key]/page.tsx")).toBe("/issues/[key]");
    expect(routeOf("page.tsx")).toBe("/");
  });
});

describe("ios audit", () => {
  it("counts .buttonStyle(.borderedProminent) as an ad-hoc button and kit styles separately", () => {
    const src = [
      "import SwiftUI",
      "struct Demo: View {",
      "  var body: some View {",
      '    Button("Go") { }.buttonStyle(.borderedProminent)',
      '    Button("Two") { }.buttonStyle(TLPrimaryButtonStyle())',
      '    // Button("c") { }.buttonStyle(.plain)',
      '    Text("Button(\\"x\\")")',
      "  }",
      "}",
    ].join("\n");
    const c = countIosFile(src);
    expect(c.adHocButtonStyles).toBe(1);
    expect(c.kitButtonStyles).toBe(1);
    expect(c.buttons).toBe(2);
  });

  it("counts ContentUnavailableView, ProgressView and spacing literals", () => {
    const src = [
      "struct Demo: View {",
      "  var body: some View {",
      '    VStack(spacing: 12) { ProgressView() ; ContentUnavailableView("x", systemImage: "y") }.padding(16)',
      "  }",
      "}",
    ].join("\n");
    expect(countIosFile(src)).toMatchObject({ progressView: 1, contentUnavailableView: 1, spacingLiterals: 2 });
  });

  it("lists View structs and skips other conformances", () => {
    const src = "struct A: View {}\nstruct B<T>: Identifiable, View {}\nstruct C: ViewModifier {}\nstruct D: App {}";
    expect(swiftViewNames(src)).toEqual(["A", "B"]);
  });

  it("scans only files that declare a view and assigns owners", () => {
    const root = fixtureRoot({
      "apps/ios/Sources/tallyline_ios/Shell/ShellView.swift": "struct ShellView: View {}",
      "apps/ios/Sources/tallyline_ios/Settings/AboutView.swift": "struct AboutView: View {}",
      "apps/ios/Sources/tallyline_ios/Haptics.swift": "enum Haptics {}",
    });
    const ios = auditIos(root);
    expect(ios.rows.map((r) => [r.file.split("/").pop(), r.owner])).toEqual([
      ["AboutView.swift", "U12"],
      ["ShellView.swift", "U11"],
    ]);
    expect(iosOwner("Projects/ProjectDetailView.swift").owner).toBe("U11");
  });
});

describe("repository audit", () => {
  let report: AuditReport;
  let audit: string;
  beforeAll(() => {
    report = runAudit(repoRoot);
    audit = readFileSync(join(repoRoot, "docs", "design", "v1", "audit.md"), "utf8");
  });

  it("covers every web page and gives each an owning unit", () => {
    expect(report.web.pages.length).toBeGreaterThan(0);
    for (const p of report.web.pages) {
      expect(["U8", "U9", "U10"], `${p.file} has no owner: map its route in webOwner (audit.ts)`).toContain(p.owner);
    }
  });

  it("the design gate screen list covers every web route that renders with seeded data", () => {
    // routes that need a one-time token or a pre-bootstrap instance cannot render from seed data
    const needsExternalState = new Set(["/bootstrap", "/join/[token]", "/oauth/consent"]);
    const gated = new Set([...SCREENS.map((s) => s.path), ...REDIRECT_ONLY.map((r) => r.path)]);
    const toGatePath = (route: string) => route.replace("[key]", ":issue").replace("[id]", ":project");
    const missing = report.web.pages.map((p) => p.route).filter((r) => !needsExternalState.has(r) && !gated.has(toGatePath(r)));
    expect(missing, "add these routes to tools/e2e/lib/screens.ts").toEqual([]);
  });

  it("covers every iOS view and gives each file an owning unit", () => {
    expect(report.ios.views.length).toBeGreaterThan(0);
    for (const r of report.ios.rows) {
      expect(["U11", "U12"], `${r.file} owner`).toContain(r.owner);
    }
  });

  it("lists every route, file and view in docs/design/v1/audit.md", () => {
    const hint = "regenerate with: pnpm --filter @tallyline/design-audit audit:md > docs/design/v1/audit.md";
    for (const p of report.web.pages) {
      expect(audit, `${p.file}: ${hint}`).toContain(`\`${p.route}\``);
    }
    for (const r of report.ios.rows) {
      expect(audit, `${r.file}: ${hint}`).toContain(r.file.replace("apps/ios/Sources/tallyline_ios/", ""));
      for (const v of r.views) expect(audit, `${v}: ${hint}`).toContain(v);
    }
    expect(audit).not.toContain("UNOWNED");
  });
});
