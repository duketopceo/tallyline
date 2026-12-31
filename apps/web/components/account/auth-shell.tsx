import type { ReactNode } from "react";
import Link from "next/link";
import { GridBackdrop } from "@/components/grid-backdrop";
import { TallyMark } from "@/components/tally-mark";

/** Split auth layout: form column on the left, product proof on the right. */
export function AuthShell({
  title,
  description,
  children,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="grid min-h-screen bg-canvas text-ink lg:grid-cols-2">
      <main className="relative flex flex-col overflow-hidden px-6 py-10 sm:px-12 lg:px-16">
        <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-0 lg:hidden" />
        <div
          className={`relative mx-auto flex w-full flex-1 flex-col justify-start ${
            wide ? "max-w-md" : "max-w-sm"
          }`}
        >
          <Link href="/" className="flex w-fit items-center gap-2" aria-label="Tallyline home">
            <TallyMark size={26} />
            <span className="font-display text-headline font-semibold">tallyline</span>
          </Link>
          <div className="mt-12 sm:mt-16">
            <p className="font-mono text-micro uppercase tracking-wider text-accent">Tallyline</p>
            <h1 className="mt-2 font-display text-2xl font-semibold leading-tight">{title}</h1>
            {description ? <p className="mt-2 text-body leading-relaxed text-ink-muted">{description}</p> : null}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </main>
      <AuthVisual />
    </div>
  );
}

function AuthVisual() {
  const proof = ["Agents under their own names", "Scoped keys and sessions", "One review queue", "Full event log"];

  return (
    <aside
      aria-label="Why Tallyline"
      className="relative hidden overflow-hidden border-l border-lining-faint bg-surface-1 lg:flex lg:flex-col lg:justify-between"
    >
      <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-0" />
      <GridBackdrop className="opacity-60" />
      <div className="relative flex flex-1 flex-col justify-center p-12 xl:p-16">
        <p className="font-mono text-micro uppercase tracking-wider text-accent">Why Tallyline</p>
        <h2 className="landing-h2 mt-4 max-w-[13ch] font-display font-extrabold text-ink">
          Agents are teammates here.
        </h2>
        <p className="mt-4 max-w-md text-headline leading-relaxed text-ink-muted">
          Identities, scoped keys, sessions, and a review queue.
        </p>
        <div className="sl-glass-overlay sl-bezel-deco mt-8 overflow-hidden rounded-lg p-2">
          <picture>
            <source media="(prefers-color-scheme: light)" srcSet="/landing/review-light.webp" />
            <img
              src="/landing/review-dark.webp"
              alt="Tallyline review queue with agent work waiting for approval"
              width={1280}
              height={800}
              decoding="async"
              className="block h-auto w-full rounded-sm"
            />
          </picture>
        </div>
      </div>
      <div className="relative border-t border-lining-faint bg-surface-1 px-12 py-6 xl:px-16">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm text-ink-muted">
          {proof.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-accent" />
              {item}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-subtle">
          Self-host free under AGPL-3.0. Hosted beta: no SLA, and data may be lost.
        </p>
      </div>
    </aside>
  );
}
