const chipClass =
  "inline-flex shrink-0 items-center rounded-pill bg-surface-3 px-2 py-0.5 font-mono text-micro text-ink-muted";

const hoverLiftClass =
  "transition-transform duration-(--duration-slow) ease-standard group-hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none";

type BoardItem = { id: string; title: string; who: string; active?: boolean; review?: boolean };
type BoardColumn = { name: string; short: string; tone: string; items: BoardItem[] };

export function BoardVisual() {
  const columns: BoardColumn[] = [
    {
      name: "Triage",
      short: "Triage",
      tone: "bg-lining-strong",
      items: [{ id: "ENG-142", title: "Rate-limit agent keys", who: "claude" }],
    },
    {
      name: "In progress",
      short: "Doing",
      tone: "bg-accent",
      items: [{ id: "ENG-128", title: "Review queue filters", who: "codex", active: true }],
    },
    {
      name: "In review",
      short: "Review",
      tone: "bg-lining-strong",
      items: [{ id: "ENG-119", title: "Revert diff view", who: "claude", review: true }],
    },
  ];

  return (
    <div aria-hidden="true" className="relative min-h-[16rem] overflow-hidden px-4 pb-2 pt-4 md:px-6">
      <div className="grid h-full grid-cols-3 gap-2 md:gap-3">
        {columns.map((column) => (
          <div key={column.name} className="min-w-0 rounded-md bg-surface-2 p-2 md:p-3">
            <div className="flex items-center gap-1.5 md:gap-2">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${column.tone}`} />
              <span className="min-w-0 font-mono text-micro uppercase leading-tight tracking-wider text-ink-subtle">
                <span className="md:hidden">{column.short}</span>
                <span className="hidden md:inline">{column.name}</span>
              </span>
              <span className="ml-auto shrink-0 font-mono text-micro text-ink-tertiary">1</span>
            </div>
            <div className="mt-2 space-y-2 md:mt-3">
              {column.items.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-sm bg-surface-1 p-2 md:p-3 ${hoverLiftClass}`}
                >
                  <p className="font-mono text-micro text-ink-subtle">{item.id}</p>
                  <p className="mt-1 text-xs font-semibold leading-snug text-ink md:text-sm">
                    {item.title}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 md:mt-3">
                    <span className={chipClass}>{item.who}</span>
                    {item.active ? (
                      <span className="inline-flex items-center gap-1 font-mono text-micro text-accent">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent motion-safe:animate-pulse" />
                        working
                      </span>
                    ) : null}
                    {item.review ? (
                      <span className="inline-flex items-center gap-1 font-mono text-micro text-ink-muted">
                        ready for review
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReviewVisual() {
  const rows = [
    { id: "ENG-131", title: "Approve agent work", who: "claude", age: "14m", state: "Ready" },
    { id: "ENG-127", title: "Session log attached", who: "codex", age: "8m", state: "Open" },
    { id: "ENG-119", title: "Pull request 128", who: "claude", age: "2m", state: "Approved" },
  ];

  return (
    <div aria-hidden="true" className="flex flex-1 flex-col justify-center gap-2 px-4 pb-2 pt-4 md:px-6">
      <div className="flex items-center justify-between px-1 font-mono text-micro uppercase tracking-wider text-ink-subtle">
        <span>Review queue</span>
        <span>Oldest first</span>
      </div>
      <div className="space-y-2">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className={`rounded-md p-3 ${index === 0 ? "bg-surface-3" : "bg-surface-2"} ${hoverLiftClass}`}
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-micro text-ink-subtle">{row.id}</span>
              <span
                className={`ml-auto rounded-pill px-2 py-0.5 font-mono text-micro ${
                  index === 0 ? "bg-accent/15 text-accent" : "bg-surface-1 text-ink-muted"
                }`}
              >
                {row.state}
              </span>
            </div>
            <p className="mt-1.5 text-sm font-semibold leading-snug text-ink">{row.title}</p>
            <p className="mt-1 font-mono text-micro text-ink-subtle">
              {row.who} · {row.age} ago
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProvenanceVisual() {
  const events = [
    { actor: "claude", text: "moved ENG-128 to in review", meta: "session 482" },
    { actor: "claude", text: "edited the description", meta: "before → after kept" },
    { actor: "luke", text: "reverted one edit", meta: "one click" },
  ];

  return (
    <div aria-hidden="true" className="flex flex-1 flex-col justify-center px-4 pb-2 pt-4 md:px-6">
      <div className="rounded-md bg-surface-2 p-3 md:p-4">
        <ol className="relative ml-1.5 space-y-4 border-l border-lining-faint pl-4">
          {events.map((event, index) => (
            <li key={event.text} className="relative">
              <span
                className={`absolute -left-[1.32rem] top-1 h-2 w-2 rounded-full ${
                  index === 0 ? "bg-accent" : "bg-lining-strong"
                }`}
              />
              <p className="font-mono text-micro text-ink-subtle">{event.actor}</p>
              <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{event.text}</p>
              <p className="mt-0.5 font-mono text-micro text-ink-subtle">{event.meta}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function KeyboardVisual() {
  const keys = ["G", "I", "J", "K"];
  const shortcuts = [
    { keys: "J K", label: "Move selection" },
    { keys: "Enter", label: "Open issue" },
    { keys: "Space", label: "Peek" },
    { keys: "?", label: "Shortcut help" },
  ];

  return (
    <div aria-hidden="true" className="flex flex-1 flex-col justify-center gap-4 px-4 pb-2 pt-4 md:flex-row md:items-center md:gap-6 md:px-6">
      <div className="flex items-center gap-2">
        {keys.map((key, index) => (
          <kbd
            key={key}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-md bg-surface-2 font-mono text-sm font-semibold text-ink shadow-none ${
              index === 2 ? "-translate-y-1 text-accent" : ""
            }`}
          >
            {key}
          </kbd>
        ))}
      </div>
      <div className="min-w-0 flex-1 divide-y divide-lining-faint">
        {shortcuts.map((shortcut) => (
          <div key={shortcut.keys} className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0">
            <span className="text-sm text-ink">{shortcut.label}</span>
            <kbd className="rounded-sm bg-surface-2 px-2 py-0.5 font-mono text-micro text-ink-muted">
              {shortcut.keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
}
