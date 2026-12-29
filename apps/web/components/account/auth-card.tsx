import type { ReactNode } from "react";
import { TallyMark } from "@/components/tally-mark";

// the signed-out card shell shared by sign-in-adjacent pages
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas px-4 py-10 text-ink">
      <div aria-hidden className="sl-ambient-bloom pointer-events-none absolute inset-0" />
      <div className="sl-glass-overlay sl-bezel-deco relative w-full max-w-sm overflow-hidden rounded-md p-6">
        <div aria-hidden className="mx-auto mb-4 h-1.5 w-24 border-x-4 border-b-2 border-accent" />
        <div className="flex items-center gap-2">
          <TallyMark size={24} />
          <span className="font-display text-title font-semibold">tallyline</span>
        </div>
        <h1
          className="mt-2 h-7 truncate font-display text-headline font-semibold leading-7"
          title={title}
        >
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}
