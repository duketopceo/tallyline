"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, type SettingsSection } from "@/lib/settings-nav";

// Grouped section list beside every settings page at md and up. The overview
// (/settings) is itself the navigation, so the sidebar steps aside there.
export function SettingsNav({ sections }: { sections: SettingsSection[] }) {
  const pathname = usePathname();
  if (pathname === "/settings") return null;
  const current = activeHref(pathname);
  return (
    <nav
      aria-label="Settings"
      className="sl-glass-chrome sticky top-0 z-10 hidden max-h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r border-lining-faint px-2 pb-6 md:flex"
    >
      <Link
        href="/settings"
        className="mx-0 mt-3 flex h-8 items-center rounded-sm px-2 font-display text-body font-semibold text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Settings
      </Link>
      {sections.map((s) => (
        <div key={s.id} role="group" aria-labelledby={`settings-nav-${s.id}`}>
          <p
            id={`settings-nav-${s.id}`}
            className="px-2 pb-1 pt-4 font-mono text-micro font-medium uppercase tracking-[0.4px] text-ink-subtle"
          >
            {s.label}
          </p>
          <ul>
            {s.items.map((i) => {
              const active = current === i.href;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex h-8 items-center rounded-sm px-2 text-body transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      active ? "bg-surface-3 text-ink" : "text-ink-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    {active && (
                      <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 bg-accent" />
                    )}
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
