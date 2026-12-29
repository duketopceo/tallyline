import Link from "next/link";

// Public trust pages (PLAN-016). Shared by the landing footer, the sign-in
// card and the legal pages themselves, so the set never drifts.
export const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/security", label: "Security" },
  { href: "/status", label: "Status" },
] as const;

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Legal and trust" className={className}>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {LEGAL_LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="rounded-xs underline-offset-2 transition-colors duration-(--duration-fast) ease-standard hover:text-ink-muted hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
