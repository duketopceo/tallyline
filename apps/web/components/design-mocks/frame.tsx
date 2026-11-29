import Link from "next/link";
import type { ReactNode } from "react";
import { sidebarProjects } from "@/lib/design-fixtures";
import { TallyMark } from "@/components/tally-mark";

// Mock app frame: the Design v1 sidebar (DESIGN.md Information Architecture).
// Four sections in order: Following, Work, Planning, Settings. Below 1024 px the
// sidebar becomes a top bar, as the real shell will.

const WORK = ["My issues", "Inbox", "Triage", "Review", "Board", "Issues", "Support"];
const PLANNING = ["Roadmap", "Cycles", "Insights", "Activity"];

function NavItem({ label, current, hint, badge }: { label: string; current?: boolean; hint?: string; badge?: ReactNode }) {
  return (
    <a
      href="#"
      aria-current={current ? "page" : undefined}
      className={`flex min-h-8 items-center max-[480px]:min-h-11 gap-2 rounded-sm px-2 text-body transition-colors ${
        current ? "bg-accent-soft text-ink" : "text-ink-subtle hover:bg-surface-2 hover:text-ink"
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {badge}
      </span>
      {hint ? <span className="font-mono text-micro text-ink-tertiary">{hint}</span> : null}
    </a>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="px-2 pb-1 pt-4 text-micro font-medium uppercase text-ink-tertiary">{children}</p>;
}

export function MockSidebar({ current, projectId }: { current: string; projectId?: string }) {
  return (
    <nav aria-label="Primary" className="flex h-full flex-col overflow-y-auto border-r border-lining-faint bg-canvas px-2 py-3 scroll-quiet">
      <div className="flex h-8 items-center gap-2 px-2 text-body font-semibold text-ink">
        <TallyMark size={16} />
        Tallyline
      </div>
      <SectionLabel>Following</SectionLabel>
      <NavItem label="Overview" current={current === "overview"} hint="g o" />
      {sidebarProjects.map((p) => (
        <NavItem
          key={p.id}
          label={p.name}
          current={projectId === p.id}
          badge={
            <span className="flex gap-1.5 pb-1 font-mono text-micro tabular-nums empty:hidden">
              {p.waiting > 0 ? <span className="text-urgent">{p.waiting} waiting</span> : null}
              {p.live > 0 ? <span className="text-healthy">{p.live} live</span> : null}
            </span>
          }
        />
      ))}
      <SectionLabel>Work</SectionLabel>
      {WORK.map((w) => (
        <NavItem key={w} label={w} current={current === w.toLowerCase()} />
      ))}
      <SectionLabel>Planning</SectionLabel>
      {PLANNING.map((w) => (
        <NavItem key={w} label={w} current={current === w.toLowerCase()} />
      ))}
      <SectionLabel>Settings</SectionLabel>
      <NavItem label="Settings" current={current === "settings"} hint="g ," />
    </nav>
  );
}

export function MockFrame({
  current,
  projectId,
  title,
  children,
}: {
  current: string;
  projectId?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="h-dvh min-w-0 bg-canvas text-ink lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <div className="hidden h-dvh lg:block">
        <MockSidebar current={current} {...(projectId ? { projectId } : {})} />
      </div>
      <div className="flex h-dvh min-w-0 flex-col">
        <header className="flex h-10 shrink-0 items-center gap-2 border-b border-lining-faint px-4 lg:hidden">
          <TallyMark size={16} />
          <span className="min-w-0 flex-1 truncate text-body font-semibold">{title}</span>
          <Link href="/design/mocks" className="text-xs text-ink-subtle">
            All mocks
          </Link>
        </header>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
