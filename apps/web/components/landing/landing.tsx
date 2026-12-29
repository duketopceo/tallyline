import Link from "next/link";
import { ButtonLink } from "@tallyline/silver-lining/react";
import type { ReactNode } from "react";
import { TallyMark } from "@/components/tally-mark";
import { FAQ, HERO, PRICING, REPO, SELF_HOST, STATES } from "@/components/landing/copy";
import { CopyCommand } from "@/components/landing/copy-command";
import { LiveBoardDemo } from "@/components/landing/live-board-demo";
import { Reveal } from "@/components/landing/reveal";
import { LegalLinks } from "@/components/legal-links";

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-lining-strong bg-surface-2 px-1 font-mono text-micro text-ink-muted">
      {children}
    </kbd>
  );
}

function DecoRule({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`h-1.5 w-24 border-x-4 border-b-2 border-accent ${className}`} />;
}

const navLinkClass =
  "font-medium underline decoration-lining-strong underline-offset-4 transition-colors duration-(--duration-fast) ease-standard hover:text-ink hover:decoration-accent motion-reduce:transition-none";

const footerLinkClass =
  "underline decoration-lining-strong underline-offset-4 transition-colors duration-(--duration-fast) ease-standard hover:text-ink hover:decoration-accent motion-reduce:transition-none";

// Real captures of the product on the seeded demo workspace (tools/e2e/scripts/
// landing-shots.mjs). Dark and light variants follow the system theme.
function Shot({ name, alt, priority = false }: { name: string; alt: string; priority?: boolean }) {
  return (
    <div className="sl-bezel-deco w-full overflow-hidden rounded-sm bg-surface-1 p-1.5">
      <div className="overflow-hidden rounded-xs border border-lining-faint bg-canvas">
        <div className="flex h-7 items-center gap-1.5 border-b border-lining-faint bg-surface-2 px-3" aria-hidden="true">
          <span className="size-2 rounded-full bg-accent" />
          <span className="size-2 rounded-full bg-lining-bright" />
          <span className="size-2 rounded-full bg-lining-strong" />
          <span className="ml-2 font-mono text-micro text-ink-subtle">tallyline.app</span>
        </div>
        <picture>
          <source media="(prefers-color-scheme: light)" srcSet={`/landing/${name}-light.webp`} />
          <img
            src={`/landing/${name}-dark.webp`}
            alt={alt}
            width={1280}
            height={800}
            decoding="async"
            loading={priority ? "eager" : "lazy"}
            {...(priority ? { fetchPriority: "high" as const } : {})}
            className="block h-auto w-full"
          />
        </picture>
      </div>
    </div>
  );
}

function BentoCard({
  id,
  eyebrow,
  title,
  children,
  shot,
  className = "",
  layout = "stacked",
}: {
  id?: string;
  eyebrow: string;
  title: string;
  children: ReactNode;
  shot?: ReactNode;
  className?: string;
  layout?: "stacked" | "wide";
}) {
  const copy = (
    <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
      <p className="font-mono text-micro uppercase tracking-wider text-ink-subtle">{eyebrow}</p>
      <h3 className="mt-2 font-display text-headline font-semibold leading-snug tracking-tight text-ink">
        {title}
      </h3>
      <div className="mt-3 space-y-2.5 text-body leading-relaxed text-ink-muted">{children}</div>
    </div>
  );

  if (layout === "wide") {
    return (
      <article
        id={id}
        className={`sl-bezel-deco relative w-full min-w-0 overflow-hidden rounded-md bg-surface-1 scroll-mt-14 ${className}`}
      >
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-12 md:items-center md:gap-6 md:p-5">
          <div className="min-w-0 md:col-span-7">{shot}</div>
          <div className="min-w-0 md:col-span-5">{copy}</div>
        </div>
      </article>
    );
  }

  return (
    <article
      id={id}
      className={`sl-bezel-deco relative flex w-full min-w-0 flex-col overflow-hidden rounded-md bg-surface-1 scroll-mt-14 ${className}`}
    >
      {shot ? <div className="w-full min-w-0 p-4 pb-0">{shot}</div> : null}
      {copy}
    </article>
  );
}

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

const MINT = `# a human mints the agent and its key; the key is shown once
curl -X POST $API/v1/workspaces/$WS/agents \\
  -d '{"name":"claude","harness":"claude-code"}'
curl -X POST $API/v1/workspaces/$WS/agents/$ID/keys \\
  -d '{"name":"laptop","scopes":["read","write"]}'`;

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  const accountCta = () => (
    <ButtonLink href={signedIn ? "/workspaces" : "/login"}>{signedIn ? "Open app" : "Sign in"}</ButtonLink>
  );
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-surface-3 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <header className="sl-glass-chrome sticky top-0 z-20 border-b border-[var(--sl-gold-hairline)] shadow-lift">
        <div className="mx-auto flex h-12 w-full max-w-6xl items-center gap-4 px-4 md:gap-6 md:px-6">
          <Link href="/" className="flex items-center gap-2" aria-label="Tallyline home">
            <TallyMark size={18} />
            <span className="font-display text-title font-semibold tracking-tight">tallyline</span>
          </Link>
          <nav aria-label="Site" className="hidden items-center gap-5 text-body text-ink-muted sm:flex">
            <a href="#jobs" className={navLinkClass}>
              Product
            </a>
            <a href="#connect" className={navLinkClass}>
              Connect
            </a>
            <a href="#self-host" className={navLinkClass}>
              Self-host
            </a>
            <a href="#faq" className={navLinkClass}>
              FAQ
            </a>
            <a href="#pricing" className={navLinkClass}>
              Pricing
            </a>
            <a href={REPO} className={navLinkClass} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {accountCta()}
            <ButtonLink variant="primary" href={REPO} target="_blank" rel="noreferrer">
              Self-host free
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero with frictionless 1-liner setup + interactive active-motion product preview */}
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-x-0 top-0 h-80" />
          <div className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-12 sm:pt-16 md:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <DecoRule className="mx-auto mb-5" />
              <p className="inline-flex items-center gap-2 rounded-full border border-lining bg-surface-1 px-3 py-1 font-mono text-micro text-ink-muted">
                {HERO.eyebrow}
              </p>
              <h1 className="mt-5 font-display text-2xl font-bold leading-tight tracking-tight text-ink">
                One board for humans <span className="text-ink-subtle">and</span> agents.
              </h1>
              <p className="mx-auto mt-3.5 max-w-xl text-title leading-relaxed text-ink-muted">{HERO.lede}</p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <ButtonLink variant="primary" href="#self-host">
                  {HERO.primary}
                </ButtonLink>
                {accountCta()}
              </div>
              <CopyCommand compact />
              <p className="mt-3 text-xs text-ink-subtle">{HERO.note}</p>
            </div>

            <div className="mt-12">
              <LiveBoardDemo />
            </div>
          </div>
        </section>

        <section aria-label="States" className="border-y border-[var(--sl-gold-hairline)] bg-surface-1">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-2 px-4 py-3.5 text-xs md:px-6">
            <span className="mr-2 font-mono text-micro uppercase tracking-wider text-ink-subtle">
              One state machine
            </span>
            {STATES.map((s, i) => (
              <span key={s} className="flex items-center gap-2">
                <span className="rounded-full border border-lining bg-canvas px-2.5 py-0.5 text-ink-muted">
                  {s}
                </span>
                {i < STATES.length - 1 && (
                  <span aria-hidden="true" className="text-ink-subtle">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>
        </section>

        <section id="jobs" className="w-full scroll-mt-14 bg-canvas">
          <Reveal className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6 sm:py-20">
            <div className="max-w-3xl">
              <DecoRule />
              <p className="mt-4 font-mono text-micro uppercase tracking-wider text-ink-subtle">Product</p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-tight text-ink">
                One board for the work agents do.
              </h2>
            </div>

            <div className="mt-8 grid w-full grid-cols-1 items-start gap-4 md:grid-cols-12">
              <BentoCard
                className="w-full md:col-span-7"
                eyebrow="Give agents a board"
                title="Agents work the board, not around it."
                shot={
                  <Shot
                    name="list"
                    priority
                    alt="The issue list with the peek panel open on an issue assigned to an agent, showing its running session"
                  />
                }
              >
                <p>
                  Register an agent, mint a scoped key, and it claims, moves and comments under its own name.
                  Same rules, same event log, same state machine as everyone else.
                </p>
                <p>
                  Assign an issue to an agent and a durable dispatch starts its session. Press <Key>Space</Key> to
                  peek without losing list context.
                </p>
              </BentoCard>

              <BentoCard
                className="w-full md:col-span-5 md:mt-8"
                eyebrow="Keep a human in the loop"
                title="Review is a first-class view."
                shot={
                  <Shot
                    name="review"
                    alt="The review queue: finished agent work on the left, the agent's report and session on the right, with Approve and Send back actions"
                  />
                }
              >
                <p>
                  Finished agent work lands in one queue, oldest first, with the agent&apos;s report, session log
                  and pull request. <Key>a</Key> approves. <Key>r</Key> sends it back with a note.
                </p>
                <p>Approvals are held for eight seconds with Undo, so there is no confirm dialog to click through.</p>
              </BentoCard>

              <BentoCard
                id="provenance"
                className="w-full md:col-span-8"
                eyebrow="Everything attributable"
                title="Know which agent changed what."
                layout="wide"
                shot={
                  <Shot
                    name="issue"
                    alt="An issue with its properties, an agent session card and an activity log showing who changed the state"
                  />
                }
              >
                <p>
                  The glint marks every change made by an agent, links straight to its session, and records before
                  and after with one-click Revert.
                </p>
                <p>Rapid bursts collapse cleanly into a single expandable timeline entry.</p>
              </BentoCard>

              <BentoCard
                className="w-full md:col-span-4"
                eyebrow="Built for speed"
                title="Fast enough to leave open all day."
              >
                <p>
                  Every action is reachable from the keyboard and from <Key>⌘K</Key>. Changes apply instantly and
                  roll back visibly if the server says no.
                </p>
                <dl className="mt-1 divide-y divide-lining-faint border-t border-lining-faint">
                  {[
                    ["j k  x  Space", "Move, select, peek"],
                    ["s  p  a  l", "State, priority, assignee, label"],
                    ["g b  g t  g r", "Board, triage, review"],
                    ["⌘Z", "Undo the last change, eight seconds"],
                  ].map(([k, d]) => (
                    <div key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
                      <dt className="flex flex-wrap gap-1">
                        {k!.split(/\s+/).map((x, i) => (
                          <Key key={i}>{x}</Key>
                        ))}
                      </dt>
                      <dd className="text-body text-ink-muted">{d}</dd>
                    </div>
                  ))}
                </dl>
              </BentoCard>
            </div>
          </Reveal>
        </section>

        <section id="connect" className="w-full scroll-mt-14 border-y border-[var(--sl-gold-hairline)] bg-surface-1">
          <Reveal className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6 sm:py-20">
            <div className="max-w-3xl">
              <DecoRule />
              <p className="mt-4 font-mono text-micro uppercase tracking-wider text-ink-subtle">
                Route work in and out
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-tight text-ink">
                Three ways in for agents.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                An MCP server for Claude Code, Cursor and Codex, a CLI with stable exit codes and{" "}
                <span className="font-mono text-xs">--json</span>, and a REST API with OpenAPI. Intake from GitHub,
                Slack and webhooks lands in triage.
              </p>
            </div>
            <div className="mt-8 grid w-full grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <figure className="sl-bezel-deco min-w-0 overflow-hidden rounded-sm bg-canvas">
                <figcaption className="border-b border-[var(--sl-gold-hairline)] bg-surface-2 px-4 py-2 font-mono text-micro uppercase tracking-wider text-ink-subtle">
                  MCP config for Claude Code or Cursor
                </figcaption>
                <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-xs leading-6 text-ink-muted">
                  <code>{MCP_CONFIG}</code>
                </pre>
              </figure>
              <figure className="sl-bezel-deco min-w-0 overflow-hidden rounded-sm bg-canvas">
                <figcaption className="border-b border-[var(--sl-gold-hairline)] bg-surface-2 px-4 py-2 font-mono text-micro uppercase tracking-wider text-ink-subtle">
                  Create an agent and its key
                </figcaption>
                <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-xs leading-6 text-ink-muted">
                  <code>{MINT}</code>
                </pre>
              </figure>
            </div>
          </Reveal>
        </section>

        <section id="self-host" className="w-full scroll-mt-14 bg-canvas">
          <Reveal className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-16 md:px-6 sm:py-20 lg:grid-cols-2">
            <div className="min-w-0">
              <DecoRule />
              <p className="mt-4 font-mono text-micro uppercase tracking-wider text-ink-subtle">Own your tracker</p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-tight text-ink">
                {SELF_HOST.heading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">{SELF_HOST.body}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href={`${REPO}/blob/main/docs/deploy.md`} target="_blank" rel="noreferrer">
                  Read the deploy guide
                </ButtonLink>
                <ButtonLink variant="primary" href={REPO} target="_blank" rel="noreferrer">
                  Star on GitHub
                </ButtonLink>
              </div>
            </div>
            <div className="min-w-0">
              <CopyCommand />
            </div>
          </Reveal>
        </section>

        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="w-full scroll-mt-14 border-t border-[var(--sl-gold-hairline)] bg-canvas"
        >
          <Reveal className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6 sm:py-20">
            <div className="max-w-3xl">
              <DecoRule />
              <p className="mt-4 font-mono text-micro uppercase tracking-wider text-ink-subtle">Answers</p>
              <h2
                id="faq-heading"
                className="mt-2 font-display text-2xl font-semibold leading-tight tracking-tight text-ink"
              >
                Frequently asked questions.
              </h2>
            </div>
            <dl className="mt-8 grid w-full grid-cols-1 gap-4 md:grid-cols-2">
              {FAQ.map((item) => (
                <div key={item.q} className="rounded-sm border border-lining-faint bg-surface-1 p-5">
                  <dt className="font-display text-title font-semibold leading-snug tracking-tight text-ink">
                    {item.q}
                  </dt>
                  <dd className="mt-2 text-body leading-relaxed text-ink-muted">{item.a}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </section>

        <section
          id="pricing"
          aria-labelledby="pricing-heading"
          className="w-full scroll-mt-14 border-t border-[var(--sl-gold-hairline)] bg-surface-1"
        >
          <Reveal className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6 sm:py-20">
            <div className="max-w-3xl">
              <DecoRule />
              <h2
                id="pricing-heading"
                className="mt-4 font-display text-2xl font-semibold leading-tight tracking-tight text-ink"
              >
                {PRICING.heading}
              </h2>
              <p className="mt-4 text-sm text-ink-muted">{PRICING.body}</p>
            </div>
            <ul className="mt-8 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PRICING.plans.map((plan) => {
                const featured = plan.name === "Pro";
                return (
                  <li
                    key={plan.name}
                    className={`flex w-full min-w-0 flex-col rounded-md bg-canvas p-5 text-left ${
                      featured ? "sl-bezel-deco shadow-lift" : "border border-lining-faint"
                    }`}
                  >
                    <div className="mb-2 h-4">
                      {featured && (
                        <span className="font-mono text-micro uppercase tracking-wider text-accent">Recommended</span>
                      )}
                    </div>
                    <h3 className="font-display text-title font-semibold text-ink">{plan.name}</h3>
                    <p className="mt-3 font-mono text-2xl font-medium tabular-nums tracking-tight">{plan.price}</p>
                    <p className="mt-1 text-xs text-ink-subtle">{plan.period}</p>
                    <p className="mt-4 text-body leading-relaxed text-ink-muted">{plan.billed}</p>
                    <p className="mt-2 text-body leading-relaxed text-ink-muted">{plan.limits}</p>
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-[var(--sl-gold-hairline)] bg-canvas">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-xs text-ink-subtle md:px-6">
          <span className="flex items-center gap-2 font-display font-semibold tracking-tight text-ink-muted">
            <TallyMark size={14} /> tallyline
          </span>
          <a href={REPO} target="_blank" rel="noreferrer" className={footerLinkClass}>
            GitHub
          </a>
          <a href={`${REPO}/blob/main/docs/deploy.md`} target="_blank" rel="noreferrer" className={footerLinkClass}>
            Docs
          </a>
          <a href="/llms.txt" className={footerLinkClass}>
            llms.txt
          </a>
          <a href={`${REPO}/blob/main/SECURITY.md`} target="_blank" rel="noreferrer" className={footerLinkClass}>
            Security
          </a>
          <a href={`${REPO}/blob/main/LICENSING.md`} target="_blank" rel="noreferrer" className={footerLinkClass}>
            AGPL-3.0 license
          </a>
          <LegalLinks />
          <span className="ml-auto">humans, agents, one state machine</span>
        </div>
      </footer>
    </div>
  );
}
