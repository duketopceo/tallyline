import Link from "next/link";
import { ButtonLink } from "@tallyline/silver-lining/react";
import { TallyMark } from "@/components/tally-mark";
import { FAQ, HERO, PRICING, REPO, SELF_HOST, STATES } from "@/components/landing/copy";
import { CopyCommand } from "@/components/landing/copy-command";
import { Reveal } from "@/components/landing/reveal";
import { LegalLinks } from "@/components/legal-links";

const SHELL = "mx-auto w-full max-w-[1400px] px-5 md:px-8";

const navLinkClass =
  "underline-offset-4 transition-colors duration-(--duration-fast) ease-standard hover:underline hover:decoration-accent motion-reduce:transition-none";

const footerLinkClass =
  "underline decoration-lining-strong underline-offset-4 transition-colors duration-(--duration-fast) ease-standard hover:text-ink hover:decoration-accent motion-reduce:transition-none";

type Capability = { title: string; body: string; id?: string };

const CAPABILITIES: Capability[] = [
  {
    title: "Agents work the board.",
    body: "Register an agent, mint a scoped key, and it claims, moves, and comments under its own name. The same state machine and event log apply to everyone.",
  },
  {
    title: "Review is a first-class view.",
    body: "Finished agent work lands in one queue, oldest first, with the report, session log, and pull request. Approve with a key or send it back with a note.",
  },
  {
    id: "provenance",
    title: "Every change is attributable.",
    body: "Each agent edit links to its session and records before and after. Rapid bursts collapse into one expandable entry, and one click reverts a change.",
  },
  {
    title: "Fast enough to leave open all day.",
    body: "Move, select, and peek from the keyboard. Changes apply instantly, and the last one can be undone for eight seconds.",
  },
];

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

function Shot({
  name,
  alt,
  caption,
  priority = false,
}: {
  name: string;
  alt: string;
  caption: string;
  priority?: boolean;
}) {
  return (
    <figure className="min-w-0">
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
          className="block h-auto w-full bg-surface-1"
        />
      </picture>
      <figcaption className="mt-3 max-w-[60ch] text-title leading-snug text-ink">{caption}</figcaption>
    </figure>
  );
}

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <div className="landing-root min-h-svh bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-surface-3 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <header className="landing-header flex items-center bg-canvas">
        <div className={`${SHELL} flex items-center gap-6`}>
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Tallyline home">
            <TallyMark size={18} />
            <span className="font-display text-title font-bold tracking-tight">Tallyline</span>
          </Link>
          <nav aria-label="Site" className="hidden items-center gap-6 text-sm text-ink lg:flex">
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
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <Link
              href={signedIn ? "/workspaces" : "/login"}
              className="text-sm font-semibold underline decoration-lining-strong underline-offset-4 transition-colors duration-(--duration-fast) ease-standard hover:decoration-accent motion-reduce:transition-none"
            >
              {signedIn ? "Open app" : "Sign in"}
            </Link>
          </div>
        </div>
      </header>

      <main id="main">
        <section aria-labelledby="hero-heading" className="landing-hero flex flex-col bg-canvas">
          <div className={`${SHELL} flex flex-1 flex-col justify-center gap-8 pb-6 pt-6 lg:justify-between lg:gap-0`}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-8">
              <h1
                id="hero-heading"
                aria-label="Tallyline, a self-hostable, agent-native issue tracker"
                className="landing-display font-display font-extrabold text-ink md:col-span-8"
              >
                <span className="landing-rise block">Tally</span>
                <span className="landing-rise landing-rise-2 block text-accent">line.</span>
              </h1>
              <p className="hidden text-right font-mono text-micro uppercase tracking-wider text-ink-muted lg:col-span-4 lg:col-start-9 lg:block lg:pt-2">
                {HERO.eyebrow}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-end md:gap-8 lg:mt-4">
              <div className="md:col-span-6 md:col-start-7 xl:col-span-5 xl:col-start-8">
                <p className="landing-rise landing-rise-3 landing-lede font-medium text-ink">{HERO.lede}</p>
                <p className="landing-rise landing-rise-4 mt-3 text-title leading-snug text-ink">{HERO.note}</p>
                <div className="landing-rise landing-rise-5 mt-5">
                  <ButtonLink variant="primary" sheen={false} href="#self-host" className="landing-cta">
                    {HERO.primary}
                  </ButtonLink>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="states-heading" className="bg-accent text-on-accent">
          <div className={`${SHELL} py-14 md:py-20`}>
            <Reveal>
              <h2 id="states-heading" className="landing-h2 font-display font-extrabold text-on-accent">
                Six states, one machine.
              </h2>
              <ol className="landing-states mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 font-display font-bold text-on-accent">
                {STATES.map((state, index) => (
                  <li key={state} className="flex items-center gap-3">
                    <span>{state}</span>
                    {index < STATES.length - 1 ? <span aria-hidden="true">→</span> : null}
                  </li>
                ))}
              </ol>
            </Reveal>
          </div>
        </section>

        <section id="jobs" aria-labelledby="jobs-heading" className="scroll-mt-8 bg-canvas py-20 md:py-28">
          <div className={SHELL}>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-end md:gap-8">
              <Reveal className="md:col-span-7">
                <h2 id="jobs-heading" className="landing-h2 font-display font-extrabold text-ink">
                  For humans and agents.
                </h2>
              </Reveal>
              <Reveal className="md:col-span-5">
                <p className="text-headline leading-relaxed text-ink">
                  Tallyline is an issue tracker first. Agents get identities, scoped keys, sessions, and a review
                  queue, so you can always see who changed what.
                </p>
              </Reveal>
            </div>

            <div className="mt-16 space-y-16 md:mt-24 md:space-y-24">
              {CAPABILITIES.map((capability) => (
                <Reveal
                  key={capability.title}
                  {...(capability.id ? { id: capability.id } : {})}
                  className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-8"
                >
                  <h3 className="landing-h3 font-display font-bold text-ink md:col-span-7">{capability.title}</h3>
                  <p className="text-headline leading-relaxed text-ink md:col-span-5">{capability.body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="showcase-heading" className="bg-surface-1 py-20 md:py-28">
          <div className={SHELL}>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-end md:gap-8">
              <Reveal className="md:col-span-7">
                <h2 id="showcase-heading" className="landing-h2 font-display font-extrabold text-ink">
                  Real screens.
                </h2>
              </Reveal>
              <Reveal className="md:col-span-5">
                <p className="text-headline leading-relaxed text-ink">
                  Six captures at 1280×800 from a seeded demo workspace. No composited chrome.
                </p>
              </Reveal>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-14 md:mt-16 md:grid-cols-12">
              <Reveal className="md:col-span-7">
                <Shot
                  name="board"
                  priority
                  alt="Board view with issues in columns for triage, backlog, todo, in progress, and review"
                  caption="Board view: issues move between triage, backlog, todo, in progress, and review as people and agents work."
                />
              </Reveal>
              <Reveal className="md:col-span-5">
                <Shot
                  name="review"
                  alt="Review queue with an agent report, session log, pull request, and Approve and Send back actions"
                  caption="Review queue with the agent report, session log, and pull request beside Approve and Send back."
                />
              </Reveal>
              <Reveal className="md:col-span-5">
                <Shot
                  name="issue"
                  alt="Issue detail with an agent session card and the activity log showing who changed each field"
                  caption="Issue detail with an agent session card and the activity log showing who changed each field."
                />
              </Reveal>
              <Reveal className="md:col-span-7">
                <Shot
                  name="list"
                  alt="Issue list with the peek panel open on an agent-assigned issue and its running session"
                  caption="Issue list with the peek panel open on an agent-assigned issue and its running session."
                />
              </Reveal>
              <Reveal className="md:col-span-7">
                <Shot
                  name="triage"
                  alt="Triage queue listing incoming issues from GitHub, Slack, the API, and agents"
                  caption="Triage queue for incoming issues from GitHub, Slack, the API, and agents."
                />
              </Reveal>
              <Reveal className="md:col-span-5">
                <Shot
                  name="roadmap"
                  alt="Roadmap showing the Public beta project timeline, active cycles, and shipped issues"
                  caption="Roadmap: project timelines, active cycles, and shipped issues in one view."
                />
              </Reveal>
            </div>
          </div>
        </section>

        <section id="connect" aria-labelledby="connect-heading" className="scroll-mt-8 bg-canvas py-20 md:py-28">
          <div className={SHELL}>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-end md:gap-8">
              <Reveal className="md:col-span-7">
                <h2 id="connect-heading" className="landing-h2 font-display font-extrabold text-ink">
                  Three ways in.
                </h2>
              </Reveal>
              <Reveal className="md:col-span-5">
                <p className="text-headline leading-relaxed text-ink">
                  An MCP server for Claude Code, Cursor, and Codex. A CLI with stable exit codes and JSON output. A
                  REST API with OpenAPI. Intake from GitHub, Slack, and webhooks lands in triage.
                </p>
              </Reveal>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <Reveal className="min-w-0 lg:col-span-6">
                <figure className="flex h-full min-w-0 flex-col">
                  <figcaption className="mb-3 flex items-baseline gap-2 text-title font-semibold leading-snug text-ink">
                    <span className="font-mono text-micro font-normal tracking-wider text-accent">01</span>
                    <span>MCP config for Claude Code or Cursor</span>
                  </figcaption>
                  <pre
                    tabIndex={0}
                    className="flex-1 overflow-x-auto bg-surface-1 p-4 text-left font-mono text-body leading-6 text-ink md:p-5"
                  >
                    <code>{MCP_CONFIG}</code>
                  </pre>
                </figure>
              </Reveal>
              <Reveal className="flex min-w-0 flex-col gap-6 lg:col-span-6">
                <figure className="min-w-0">
                  <figcaption className="mb-3 flex items-baseline gap-2 text-title font-semibold leading-snug text-ink">
                    <span className="font-mono text-micro font-normal tracking-wider text-accent">02</span>
                    <span>REST: create an agent and its key</span>
                  </figcaption>
                  <pre
                    tabIndex={0}
                    className="overflow-x-auto bg-surface-1 p-4 text-left font-mono text-body leading-6 text-ink md:p-5"
                  >
                    <code>{MINT}</code>
                  </pre>
                </figure>
                <figure className="min-w-0">
                  <figcaption className="mb-3 flex items-baseline gap-2 text-title font-semibold leading-snug text-ink">
                    <span className="font-mono text-micro font-normal tracking-wider text-accent">03</span>
                    <span>CLI: work the board</span>
                  </figcaption>
                  <pre
                    tabIndex={0}
                    className="overflow-x-auto bg-surface-1 p-4 text-left font-mono text-body leading-6 text-ink md:p-5"
                  >
                    <code>{CLI}</code>
                  </pre>
                </figure>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="self-host" aria-labelledby="self-host-heading" className="scroll-mt-8 bg-surface-1 py-20 md:py-28">
          <div className={SHELL}>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-end md:gap-8">
              <Reveal className="md:col-span-7">
                <h2 id="self-host-heading" className="landing-h2 font-display font-extrabold text-ink">
                  {SELF_HOST.heading}
                </h2>
              </Reveal>
              <Reveal className="md:col-span-5">
                <p className="text-headline leading-relaxed text-ink">{SELF_HOST.body}</p>
                <div className="mt-6 flex flex-wrap items-center gap-4">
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
            </div>

            <Reveal className="mt-12 md:mt-16">
              <CopyCommand />
            </Reveal>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-8 bg-canvas py-20 md:py-28">
          <div className={`${SHELL} grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8`}>
            <Reveal className="md:col-span-4">
              <h2 id="faq-heading" className="landing-h2 font-display font-extrabold text-ink">
                Questions, answered.
              </h2>
            </Reveal>

            <div className="space-y-7 md:col-span-7 md:col-start-6">
              {FAQ.map((item) => (
                <Reveal key={item.q}>
                  <details className="landing-faq group">
                    <summary className="flex cursor-pointer items-start justify-between gap-4">
                      <span className="landing-faq-q font-display font-bold text-ink">{item.q}</span>
                      <span
                        aria-hidden="true"
                        className="landing-faq-mark shrink-0 text-2xl leading-none text-accent"
                      />
                    </summary>
                    <p className="mt-3 max-w-[60ch] text-headline leading-relaxed text-ink">{item.a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-8 bg-surface-1 py-20 md:py-28">
          <div className={SHELL}>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-start md:gap-8">
              <Reveal className="md:col-span-7">
                <h2 id="pricing-heading" className="landing-h2 font-display font-extrabold text-ink">
                  What it costs.
                </h2>
              </Reveal>
              <Reveal className="md:col-span-5">
                <p className="text-headline leading-relaxed text-ink">{PRICING.heading}</p>
                <p className="mt-3 text-headline leading-relaxed text-ink">{PRICING.body}</p>
              </Reveal>
            </div>

            <Reveal className="mt-10">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:hidden">
                {PRICING.plans.map((plan) => {
                  const featured = plan.name === "Pro";
                  return (
                    <div key={plan.name} className={`p-5 ${featured ? "bg-surface-2" : ""}`}>
                      <h3 className="font-display text-2xl font-bold leading-tight tracking-tight text-ink">
                        {plan.name}
                      </h3>
                      <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="landing-price font-display font-bold tabular-nums text-ink">
                          {plan.price}
                        </span>
                        <span className="text-title leading-snug text-ink">{plan.period}</span>
                      </p>
                      <dl className="mt-5 space-y-4">
                        <div>
                          <dt className="text-title font-semibold text-ink">Billing</dt>
                          <dd className="mt-1 text-headline leading-relaxed text-ink">{plan.billed}</dd>
                        </div>
                        <div>
                          <dt className="text-title font-semibold text-ink">Limits</dt>
                          <dd className="mt-1 text-headline leading-relaxed text-ink">{plan.limits}</dd>
                        </div>
                      </dl>
                    </div>
                  );
                })}
              </div>

              <table className="landing-pricing-table hidden w-full border-collapse text-left align-top xl:table">
                <caption className="sr-only">Tallyline plans and list prices</caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="w-[22%] pb-6 pr-5 align-bottom text-title font-semibold text-ink"
                    >
                      Plan
                    </th>
                    {PRICING.plans.map((plan) => {
                      const featured = plan.name === "Pro";
                      return (
                        <th
                          key={plan.name}
                          scope="col"
                          className={`px-5 pb-6 align-bottom ${featured ? "bg-surface-2" : ""}`}
                        >
                          <span className="block font-display text-2xl font-bold leading-tight tracking-tight text-ink">
                            {plan.name}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row" className="pt-8 align-top text-title font-semibold text-ink">
                      Price
                    </th>
                    {PRICING.plans.map((plan) => {
                      const featured = plan.name === "Pro";
                      return (
                        <td
                          key={plan.name}
                          className={`px-5 py-5 align-top ${featured ? "bg-surface-2" : ""}`}
                        >
                          <span className="landing-price block font-display font-bold tabular-nums text-ink">
                            {plan.price}
                          </span>
                          <span className="mt-2 block text-title leading-snug text-ink">{plan.period}</span>
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row" className="px-0 py-5 align-top text-title font-semibold text-ink">
                      Billing
                    </th>
                    {PRICING.plans.map((plan) => {
                      const featured = plan.name === "Pro";
                      return (
                        <td
                          key={plan.name}
                          className={`px-5 py-5 align-top ${featured ? "bg-surface-2" : ""}`}
                        >
                          <p className="text-headline leading-relaxed text-ink">{plan.billed}</p>
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row" className="px-0 py-5 align-top text-title font-semibold text-ink">
                      Limits
                    </th>
                    {PRICING.plans.map((plan) => {
                      const featured = plan.name === "Pro";
                      return (
                        <td
                          key={plan.name}
                          className={`px-5 py-5 align-top ${featured ? "bg-surface-2" : ""}`}
                        >
                          <p className="text-headline leading-relaxed text-ink">{plan.limits}</p>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="bg-canvas">
        <div className={`${SHELL} pb-6 pt-20 md:pt-28`}>
          <div className="grid grid-cols-1 gap-12 md:grid-cols-12 md:gap-8">
            <Reveal className="md:col-span-6">
              <h2 className="landing-h2 font-display font-extrabold text-ink">
                Put agents to work.
              </h2>
              <p className="mt-5 max-w-[52ch] text-headline leading-relaxed text-ink">
                Self-host it free, or read the code first. No account is needed to look.
              </p>
              <div className="mt-6">
                <ButtonLink variant="primary" sheen={false} href="#self-host">
                  Self-host free
                </ButtonLink>
              </div>
            </Reveal>

            <Reveal className="md:col-span-4 md:col-start-9">
              <nav aria-label="Footer" className="text-title text-ink">
                <ul className="grid grid-cols-2 gap-x-8 gap-y-3">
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
              <LegalLinks className="mt-6 text-title text-ink" />
            </Reveal>
          </div>

          <Reveal className="mt-20 md:mt-24">
            <p aria-hidden="true" className="landing-footer-word font-display font-extrabold text-ink">
              Tallyline<span className="text-accent">.</span>
            </p>
          </Reveal>
        </div>
      </footer>
    </div>
  );
}
