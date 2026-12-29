import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@tallyline/silver-lining/react";
import { LegalLinks } from "@/components/legal-links";
import { TallyMark } from "@/components/tally-mark";

// Public trust pages (PLAN-016): privacy, terms, security, status.
// Static text, no tracking scripts, no third-party requests.
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-canvas text-ink">
      <div aria-hidden="true" className="sl-ambient-bloom pointer-events-none absolute inset-x-0 top-0 h-72" />
      <header className="sl-glass-chrome sticky top-0 z-20 border-b border-lining-faint">
        <div className="relative mx-auto flex h-14 max-w-3xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <TallyMark size={20} />
            <span className="font-display text-sm font-semibold tracking-tight">tallyline</span>
          </Link>
          <Link href="/login" className={`${buttonClass()} ml-auto`}>
            Sign in
          </Link>
        </div>
      </header>
      <main id="content" className="relative mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        {children}
      </main>
      <footer className="relative border-t border-lining-faint">
        <div className="mx-auto max-w-3xl px-4 py-6 text-xs text-ink-tertiary sm:px-6">
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
