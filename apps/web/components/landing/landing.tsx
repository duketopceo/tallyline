import Link from "next/link";
import { ButtonLink } from "@tallyline/silver-lining/react";
import { TallyMark } from "@/components/tally-mark";
import { GridBackdrop } from "@/components/grid-backdrop";
import {
  CAPABILITIES,
  COMPATIBLE,
  FAQ,
  HERO,
  NAV,
  PRICING,
  REPO,
  SELF_HOST,
  STATS,
} from "@/components/landing/copy";
import { BoardVisual, KeyboardVisual, ProvenanceVisual, ReviewVisual } from "@/components/landing/bento";
import { CopyCommand } from "@/components/landing/copy-command";
import { DemoVideo } from "@/components/landing/demo-video";
import { Reveal } from "@/components/landing/reveal";
import { ScrollProgress } from "@/components/landing/scroll-progress";
import { Typewriter } from "@/components/landing/typewriter";
import { LegalLinks } from "@/components/legal-links";

const SHELL = "mx-auto w-full max-w-[1240px] px-5 md:px-8";

const navLinkClass =
  "rounded-pill px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors duration-(--duration-fast) ease-standard hover:bg-surface-2 hover:text-ink motion-reduce:transition-none";

const footerLinkClass =
  "text-sm text-ink-muted transition-colors duration-(--duration-fast) ease-standard hover:text-ink motion-reduce:transition-none";

const footerHeadingClass = "font-mono text-micro uppercase tracking-wider text-ink-subtle";

const HERO_WORDS = ["agents.", "reviewers.", "teammates."] as const;

const BENTO_VISUALS = [BoardVisual, ReviewVisual, ProvenanceVisual, KeyboardVisual] as const;
const BENTO_SPANS = ["md:col-span-4", "md:col-span-2", "md:col-span-2", "md:col-span-4"] as const;

const MCP_CONFIG = `{
  "mcpServers": {
    "tallyline": {
      "command": "tallyline-mcp",
      "env": {
        "TALLYLINE_API_URL": "https://tally.example.com",
        "TALLYLINE_TOKEN": "tly_agt_…",
        "TALLYLINE_WORKSPACE": "acme"
      }
    }
  }
}`;

const MINT = `# mint the agent and its key; the key is shown once
curl -X POST $API/v1/workspaces/$WS/agents \\
  -d '{"name":"claude","harness":"claude-code"}'
curl -X POST $API/v1/workspaces/$WS/agents/$ID/keys \\
  -d '{"name":"laptop","scopes":["read","write"]}'`;

const CLI = `tallyline ready --json
tallyline claim ENG-42
tallyline done ENG-42`;

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <div className="landing-root min-h-svh bg-canvas text-ink">
      <ScrollProgress />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-surface-3 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <header className="landing-header sl-glass-chrome sticky top-0 z-40 border-b border-lining-faint">
        <div className={`${SHELL} flex min-h-[var(--landing-header)] items-center gap-4`}>
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Tallyline home">
            <TallyMark size={18} />
            <span className="font-display text-title font-bold tracking-tight">Tallyline</span>
          </Link>
          <nav aria-label="Site" className="ml-4 hidden items-center gap-1 text-sm text-ink lg:flex">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} className={navLinkClass}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:gap-4">
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              className="hidden text-sm font-medium text-ink-muted transition-colors duration-(--duration-fast) ease-standard hover:text-ink motion-reduce:transition-none md:inline"
            >
              GitHub
            </a>
            <Link
              href={signedIn ? "/workspaces" : "/login"}
              className="rounded-pill px-2 py-1 text-sm font-semibold text-ink transition-colors duration-(--duration-fast) ease-standard hover:text-accent motion-reduce:transition-none"
            >
              {signedIn ? "Open app" : "Sign in"}
            </Link>
            <ButtonLink variant="primary" size="sm" href="#self-host" className="hidden sm:inline-flex">
              {HERO.primary}
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main">
        <section aria-labelledby="hero-heading" className="landing-hero relative overflow-hidden bg-canvas">
          <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-0" />
          <GridBackdrop className="opacity-60" />
          <div className={`${SHELL} relative pb-16 pt-12 text-center md:pb-24 md:pt-16`}>
            <p className="landing-rise mx-auto inline-flex items-center gap-2 rounded-pill border border-lining-faint bg-surface-1 px-3 py-1.5">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent motion-safe:animate-pulse" />
              <span className="font-mono text-micro uppercase tracking-wider text-ink-muted">{HERO.eyebrow}</span>
            </p>
            <h1
              id="hero-heading"
              aria-label="Tallyline, a self-hostable, agent-native issue tracker"
              className="landing-display landing-rise landing-rise-2 mx-auto mt-6 max-w-[16ch] font-display font-extrabold text-ink"
            >
              <span className="block">One board for</span>
              <span className="block">
                humans and <Typewriter words={HERO_WORDS} />
              </span>
            </h1>
            <p className="landing-lede landing-rise landing-rise-3 mx-auto mt-6 max-w-[46rem] text-ink-muted">
              {HERO.lede}
            </p>
            <div className="landing-rise landing-rise-4 mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <ButtonLink variant="primary" href="#self-host" className="landing-cta w-full sm:w-auto">
                {HERO.primary}
              </ButtonLink>
              <ButtonLink variant="secondary" href="#jobs" className="landing-cta w-full sm:w-auto">
                See the board
              </ButtonLink>
            </div>
            <p className="landing-rise landing-rise-5 mx-auto mt-5 max-w-[48ch] text-sm leading-relaxed text-ink-muted">
              {HERO.note}
            </p>
            <ul className="landing-rise landing-rise-5 mx-auto mt-4 flex max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-ink-subtle">
              {["AGPL-3.0 license", "Self-host free", "MCP · CLI · REST"].map((fact) => (
                <li key={fact} className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="h-1 w-1 rounded-full bg-accent" />
                  {fact}
                </li>
              ))}
            </ul>
            <div className="landing-rise landing-rise-4 relative mx-auto mt-12 max-w-[68rem] md:mt-16">
              <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute -inset-x-8 -top-8 bottom-0 opacity-80" />
              <div className="relative text-left">
                <DemoVideo />
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Tallyline at a glance" className="border-y border-lining-faint bg-surface-1">
          <div className={`${SHELL} grid grid-cols-2 gap-x-4 gap-y-7 py-9 md:grid-cols-4 md:gap-6 md:py-11`}>
            {STATS.map((stat) => (
              <div key={stat.label} className="text-center md:text-left">
                <p className="landing-stat font-display font-extrabold tabular-nums text-ink">{stat.value}</p>
                <p className="mx-auto mt-2 max-w-[18ch] text-xs leading-snug text-ink-muted md:mx-0 md:text-sm">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Works with" className="border-b border-lining-faint bg-canvas py-8 md:py-10">
          <div className={SHELL}>
            <p className="text-center font-mono text-micro uppercase tracking-wider text-ink-subtle">
              Connect the tools you already run
            </p>
            <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 md:gap-x-9">
              {COMPATIBLE.map((name) => (
                <li
                  key={name}
                  className="font-display text-title font-bold tracking-tight text-ink-subtle transition-colors duration-(--duration-fast) ease-standard hover:text-ink motion-reduce:transition-none"
                >
                  {name}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="jobs" aria-labelledby="jobs-heading" className="scroll-mt-24 bg-canvas py-16 md:py-24">
          <div className={SHELL}>
            <div className="mx-auto max-w-3xl text-center">
              <Reveal>
                <p className="font-mono text-micro uppercase tracking-wider text-accent">The board</p>
                <h2 id="jobs-heading" className="landing-h2 mt-3 font-display font-extrabold text-ink">
                  For humans and agents.
                </h2>
                <p className="mx-auto mt-5 max-w-2xl text-headline leading-relaxed text-ink-muted">
                  Tallyline is an issue tracker first. Agents get identities, scoped keys, sessions, and a review
                  queue, so you can always see who changed what.
                </p>
              </Reveal>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:mt-14 md:grid-cols-6 md:gap-5">
              {CAPABILITIES.map((capability, index) => {
                const Visual = BENTO_VISUALS[index] ?? BoardVisual;
                const span = BENTO_SPANS[index] ?? "md:col-span-2";
                return (
                  <Reveal
                    key={capability.title}
                    {...(capability.id === "provenance" ? { id: "provenance" } : {})}
                    className={`${span} min-w-0${capability.id === "provenance" ? " scroll-mt-24" : ""}`}
                  >
                    <article className="sl-bezel-deco group relative flex h-full flex-col overflow-hidden rounded-lg bg-surface-1 transition-[transform,border-color] duration-(--duration-slow) ease-standard hover:-translate-y-1 motion-reduce:hover:translate-y-0 motion-reduce:transition-none">
                      <div
                        aria-hidden="true"
                        className="sl-ambient-bloom pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-(--duration-slow) ease-standard group-hover:opacity-100 motion-reduce:transition-none"
                      />
                      <div className="relative flex flex-1 flex-col">
                        <Visual />
                      </div>
                      <div className="relative border-t border-lining-faint p-6 md:p-7">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-micro tracking-wider text-accent">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="font-mono text-micro uppercase tracking-wider text-ink-subtle">
                            {capability.tag}
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-ink">
                          {capability.title}
                        </h3>
                        <p className="mt-3 max-w-[54ch] text-headline leading-relaxed text-ink-muted">
                          {capability.body}
                        </p>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        <section id="connect" aria-labelledby="connect-heading" className="scroll-mt-24 border-y border-lining-faint bg-surface-1 py-16 md:py-24">
          <div className={SHELL}>
            <div className="mx-auto max-w-3xl text-center">
              <Reveal>
                <p className="font-mono text-micro uppercase tracking-wider text-accent">Connect</p>
                <h2 id="connect-heading" className="landing-h2 mt-3 font-display font-extrabold text-ink">
                  Three ways in.
                </h2>
                <p className="mx-auto mt-5 max-w-2xl text-headline leading-relaxed text-ink-muted">
                  An MCP server for Claude Code, Cursor, and Codex. A CLI with stable exit codes and JSON output. A
                  REST API with OpenAPI. Intake from GitHub, Slack, and webhooks lands in triage.
                </p>
              </Reveal>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:mt-14 lg:grid-cols-12 lg:items-stretch">
              <Reveal className="min-w-0 lg:col-span-6 lg:h-full">
                <figure className="flex h-full min-w-0 flex-col">
                  <div className="sl-bezel-deco flex h-full min-w-0 flex-col overflow-hidden rounded-lg bg-canvas">
                    <figcaption className="flex items-baseline gap-2 border-b border-lining-faint bg-surface-2 px-5 py-4 text-title font-semibold leading-snug text-ink">
                      <span className="font-mono text-micro font-normal tracking-wider text-accent">01</span>
                      <span>MCP config for Claude Code or Cursor</span>
                    </figcaption>
                    <pre
                      tabIndex={0}
                      className="flex-1 overflow-x-auto p-4 text-left font-mono text-body leading-6 text-ink md:p-5"
                    >
                      <code>{MCP_CONFIG}</code>
                    </pre>
                  </div>
                </figure>
              </Reveal>
              <Reveal className="flex min-w-0 flex-col justify-between gap-5 lg:col-span-6">
                <figure className="min-w-0">
                  <div className="sl-bezel-deco overflow-hidden rounded-lg bg-canvas">
                    <figcaption className="flex items-baseline gap-2 border-b border-lining-faint bg-surface-2 px-5 py-4 text-title font-semibold leading-snug text-ink">
                      <span className="font-mono text-micro font-normal tracking-wider text-accent">02</span>
                      <span>REST: create an agent and its key</span>
                    </figcaption>
                    <pre
                      tabIndex={0}
                      className="overflow-x-auto p-4 text-left font-mono text-body leading-6 text-ink md:p-5"
                    >
                      <code>{MINT}</code>
                    </pre>
                  </div>
                </figure>
                <figure className="min-w-0">
                  <div className="sl-bezel-deco overflow-hidden rounded-lg bg-canvas">
                    <figcaption className="flex items-baseline gap-2 border-b border-lining-faint bg-surface-2 px-5 py-4 text-title font-semibold leading-snug text-ink">
                      <span className="font-mono text-micro font-normal tracking-wider text-accent">03</span>
                      <span>CLI: work the board</span>
                    </figcaption>
                    <pre
                      tabIndex={0}
                      className="overflow-x-auto p-4 text-left font-mono text-body leading-6 text-ink md:p-5"
                    >
                      <code>{CLI}</code>
                    </pre>
                  </div>
                </figure>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="self-host" aria-labelledby="self-host-heading" className="relative scroll-mt-24 overflow-hidden bg-canvas py-16 md:py-24">
          <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-0 opacity-70" />
          <div className={`${SHELL} relative grid grid-cols-1 gap-10 md:grid-cols-12 md:items-center md:gap-8`}>
            <Reveal className="md:col-span-5">
              <p className="font-mono text-micro uppercase tracking-wider text-accent">Self-host</p>
              <h2 id="self-host-heading" className="landing-h2 mt-3 font-display font-extrabold text-ink">
                {SELF_HOST.heading}
              </h2>
              <p className="mt-5 max-w-[46ch] text-headline leading-relaxed text-ink-muted">{SELF_HOST.body}</p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <ButtonLink variant="primary" sheen={false} href={REPO} target="_blank" rel="noreferrer">
                  Star on GitHub
                </ButtonLink>
                <ButtonLink
                  variant="secondary"
                  href={`${REPO}/blob/main/docs/deploy.md`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Read the deploy guide
                </ButtonLink>
              </div>
            </Reveal>

            <Reveal className="min-w-0 md:col-span-7">
              <div className="sl-bezel-deco overflow-hidden rounded-lg bg-canvas">
                <CopyCommand />
              </div>
            </Reveal>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-24 border-t border-lining-faint bg-surface-1 py-16 md:py-24">
          <div className={`${SHELL} grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8`}>
            <Reveal className="md:col-span-4">
              <p className="font-mono text-micro uppercase tracking-wider text-accent">FAQ</p>
              <h2 id="faq-heading" className="landing-h2 mt-3 font-display font-extrabold text-ink">
                Questions, answered.
              </h2>
              <p className="mt-5 max-w-[34ch] text-headline leading-relaxed text-ink-muted">
                Straight answers about hosting, agents, and GitHub sync.
              </p>
            </Reveal>

            <div className="space-y-5 md:col-span-7 md:col-start-6">
              {FAQ.map((item) => (
                <Reveal key={item.q}>
                  <details className="landing-faq border-b border-lining-faint pb-5">
                    <summary className="flex cursor-pointer items-start justify-between gap-4 rounded-sm">
                      <span className="landing-faq-q font-display font-bold text-ink">{item.q}</span>
                      <span
                        aria-hidden="true"
                        className="landing-faq-mark shrink-0 text-2xl leading-none text-accent"
                      />
                    </summary>
                    <p className="mt-3 max-w-[60ch] text-headline leading-relaxed text-ink-muted">{item.a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-24 bg-canvas py-16 md:py-24">
          <div className={SHELL}>
            <div className="mx-auto max-w-3xl text-center">
              <Reveal>
                <p className="font-mono text-micro uppercase tracking-wider text-accent">Pricing</p>
                <h2 id="pricing-heading" className="landing-h2 mt-3 font-display font-extrabold text-ink">
                  What it costs.
                </h2>
                <p className="mt-5 text-headline leading-relaxed text-ink">{PRICING.heading}</p>
                <p className="mt-3 text-headline leading-relaxed text-ink-muted">{PRICING.body}</p>
              </Reveal>
            </div>

            <Reveal className="mt-10 md:mt-14">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {PRICING.plans.map((plan) => {
                  const featured = plan.name === "Pro";
                  return (
                    <div
                      key={plan.name}
                      className={`sl-bezel-deco relative flex h-full flex-col overflow-hidden rounded-lg p-6 ${
                        featured ? "bg-surface-2" : "bg-surface-1"
                      }`}
                    >
                      {featured ? (
                        <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-0" />
                      ) : null}
                      <div className="relative flex flex-1 flex-col">
                        <h3 className="font-display text-2xl font-bold leading-tight tracking-tight text-ink">
                          {plan.name}
                        </h3>
                        <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="landing-price font-display font-bold tabular-nums text-ink">
                            {plan.price}
                          </span>
                          <span className="text-title leading-snug text-ink-muted">{plan.period}</span>
                        </p>
                        <dl className="mt-5 space-y-4 border-t border-lining-faint pt-5">
                          <div>
                            <dt className="text-title font-semibold text-ink">Billing</dt>
                            <dd className="mt-1 text-headline leading-relaxed text-ink-muted">{plan.billed}</dd>
                          </div>
                          <div>
                            <dt className="text-title font-semibold text-ink">Limits</dt>
                            <dd className="mt-1 text-headline leading-relaxed text-ink-muted">{plan.limits}</dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </section>

        <section aria-labelledby="cta-heading" className="relative overflow-hidden border-t border-lining-faint bg-surface-1">
          <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-0" />
          <GridBackdrop className="opacity-50" />
          <div className={`${SHELL} relative py-16 text-center md:py-24`}>
            <Reveal>
              <p className="font-mono text-micro uppercase tracking-wider text-accent">Open source</p>
              <h2
                id="cta-heading"
                className="landing-h2 mx-auto mt-3 max-w-[14ch] font-display font-extrabold text-ink"
              >
                Put agents to work.
              </h2>
              <p className="mx-auto mt-5 max-w-xl text-headline leading-relaxed text-ink-muted">
                Self-host it free, or read the code first. No account is needed to look.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <ButtonLink variant="primary" sheen={false} href="#self-host" className="landing-cta w-full sm:w-auto">
                  {HERO.primary}
                </ButtonLink>
                <ButtonLink variant="secondary" href={REPO} target="_blank" rel="noreferrer" className="landing-cta w-full sm:w-auto">
                  Star on GitHub
                </ButtonLink>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="bg-canvas">
        <div className={`${SHELL} py-12 md:py-16`}>
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
            <div className="md:col-span-5">
              <Link href="/" className="flex w-fit items-center gap-2" aria-label="Tallyline home">
                <TallyMark size={20} />
                <span className="font-display text-title font-bold tracking-tight">Tallyline</span>
              </Link>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-muted">
                A self-hostable, agent-native issue tracker for humans and agents.
              </p>
            </div>

            <nav aria-label="Product" className="md:col-span-2">
              <h3 className={footerHeadingClass}>Product</h3>
              <ul className="mt-4 space-y-3">
                {NAV.map((item) => (
                  <li key={item.href}>
                    <a href={item.href} className={footerLinkClass}>
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Resources" className="md:col-span-2">
              <h3 className={footerHeadingClass}>Resources</h3>
              <ul className="mt-4 space-y-3">
                <li>
                  <a href={REPO} target="_blank" rel="noreferrer" className={footerLinkClass}>
                    GitHub
                  </a>
                </li>
                <li>
                  <a
                    href={`${REPO}/blob/main/docs/deploy.md`}
                    target="_blank"
                    rel="noreferrer"
                    className={footerLinkClass}
                  >
                    Deploy guide
                  </a>
                </li>
                <li>
                  <a href="/llms.txt" className={footerLinkClass}>
                    llms.txt
                  </a>
                </li>
                <li>
                  <a
                    href={`${REPO}/blob/main/LICENSING.md`}
                    target="_blank"
                    rel="noreferrer"
                    className={footerLinkClass}
                  >
                    AGPL-3.0 license
                  </a>
                </li>
              </ul>
            </nav>

            <div className="md:col-span-3">
              <h3 className={footerHeadingClass}>Legal</h3>
              <LegalLinks className="mt-4 text-sm text-ink-muted" />
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-lining-faint pt-6 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between">
            <p>Self-host free under AGPL-3.0. Hosted beta has no SLA.</p>
            <p className="font-mono">One board. Humans and agents.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
