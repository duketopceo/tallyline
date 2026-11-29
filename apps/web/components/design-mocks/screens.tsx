import {
  boardColumns,
  issueDetail,
  mockIssues,
  overviewRows,
  roadmapPhases,
  settingsSections,
  MOCK_PROJECT,
  type MockIssue,
  type MockIssueState,
} from "@/lib/design-fixtures";
import { MockFrame } from "./frame";
import {
  Glint,
  IdChip,
  Meter,
  PageTitle,
  PrimaryButton,
  relative,
  SecondaryButton,
  StatusBadge,
  type Tone,
} from "./parts";

const ISSUE_STATE: Record<MockIssueState, [Tone, string]> = {
  triage: ["neutral", "Triage"],
  todo: ["neutral", "Todo"],
  in_progress: ["attention", "In progress"],
  in_review: ["attention", "In review"],
  done: ["healthy", "Done"],
};

export function OverviewScreen() {
  return (
    <MockFrame current="overview" title="Overview">
      <PageTitle sub="4 projects">Overview</PageTitle>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-quiet">
        <div
          className="sticky top-0 grid h-8 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-lining-faint bg-canvas px-4 text-xs font-medium text-ink-subtle md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_88px_88px_88px_minmax(0,1.2fr)]"
        >
          <span>Project</span>
          <span className="hidden md:block">Repo</span>
          <span className="text-right">Waiting</span>
          <span className="text-right">Live</span>
          <span className="hidden text-right md:block">Open</span>
          <span className="hidden md:block">Roadmap phase</span>
        </div>
        {overviewRows.map((r) => (
          <a
            key={r.id}
            href="/design/mocks/follow"
            className="grid min-h-9 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-lining-faint px-4 text-body transition-colors hover:bg-surface-1 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_88px_88px_88px_minmax(0,1.2fr)]"
          >
            <span className="min-w-0 truncate font-medium text-ink">{r.name}</span>
            <span className="hidden min-w-0 truncate font-mono text-xs text-ink-subtle md:block">{r.repo}</span>
            <span className="flex justify-end">
              {r.waiting > 0 ? (
                <StatusBadge tone="urgent" label={`${r.waiting} waiting`} />
              ) : (
                <span className="font-mono text-xs tabular-nums text-ink-tertiary">0</span>
              )}
            </span>
            <span className="flex justify-end">
              {r.live > 0 ? (
                <StatusBadge tone="healthy" label={`${r.live} live`} />
              ) : (
                <span className="font-mono text-xs tabular-nums text-ink-tertiary">0</span>
              )}
            </span>
            <span className="hidden text-right font-mono text-xs tabular-nums text-ink md:block">{r.openIssues}</span>
            <span className="hidden min-w-0 md:block">
              <span className="block truncate text-xs text-ink-subtle">{r.phase}</span>
              <span className="mt-1 block">
                <Meter done={r.phaseProgress.done} total={r.phaseProgress.total} />
              </span>
            </span>
          </a>
        ))}
      </div>
    </MockFrame>
  );
}

function IssueRow({ issue }: { issue: MockIssue }) {
  const [tone, label] = ISSUE_STATE[issue.state];
  return (
    <a
      href="/design/mocks/issue-detail"
      className="flex min-h-9 items-center gap-2 border-b border-lining-faint px-4 max-[480px]:min-h-11 text-body transition-colors hover:bg-surface-1"
    >
      <IdChip>{issue.key}</IdChip>
      <span className="min-w-0 flex-1 truncate text-ink" title={issue.title}>
        {issue.title}
      </span>
      <span className="hidden shrink-0 items-center gap-1 text-xs text-ink-subtle md:flex">
        {issue.agent ? <Glint size={12} /> : null}
        {issue.assignee}
      </span>
      <StatusBadge tone={tone} label={label} />
      <span className="hidden w-16 shrink-0 text-right font-mono text-xs tabular-nums text-ink-subtle sm:block">
        {relative(issue.updatedMinutesAgo)}
      </span>
    </a>
  );
}

export function IssuesScreen() {
  return (
    <MockFrame current="issues" title="Issues">
      <PageTitle sub={`${mockIssues.length} issues`}>Issues</PageTitle>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-lining-faint px-4">
        <SecondaryButton>Project: {MOCK_PROJECT.name}</SecondaryButton>
        <SecondaryButton>State</SecondaryButton>
        <span className="ml-auto hidden font-mono text-micro text-ink-subtle sm:block">j / k to move</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-quiet">
        {mockIssues.map((i) => (
          <IssueRow key={i.key} issue={i} />
        ))}
      </div>
    </MockFrame>
  );
}

export function IssueDetailScreen() {
  const [tone, label] = ISSUE_STATE[issueDetail.state];
  const props: [string, string][] = [
    ["Project", issueDetail.project],
    ["Assignee", issueDetail.assignee],
    ["Priority", issueDetail.priority],
    ["Plan unit", issueDetail.planRef],
  ];
  return (
    <MockFrame current="issues" title={issueDetail.key}>
      <PageTitle sub={issueDetail.key}>{issueDetail.title}</PageTitle>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-quiet lg:grid lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 px-4 py-4">
          <div className="max-w-[720px]">
            <StatusBadge tone={tone} label={label} />
            <p className="mt-3 text-sm text-ink-muted">{issueDetail.description}</p>
            <h2 className="mt-6 border-t border-lining-faint pt-2 text-body font-medium text-ink">Agent session</h2>
            <ol>
              {issueDetail.timeline.map((t, i) => (
                <li key={i} className="flex items-start gap-3 border-b border-lining-faint py-2 text-body">
                  <span className="w-14 shrink-0 font-mono text-xs tabular-nums text-ink-subtle">{relative(t.minutesAgo)}</span>
                  <span className="mt-1 shrink-0">{t.agent ? <Glint size={12} /> : null}</span>
                  <span className="min-w-0 text-ink-muted">{t.text}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4">
              <PrimaryButton href="/design/mocks/follow">Answer on Follow</PrimaryButton>
            </div>
          </div>
        </div>
        <dl className="border-t border-lining-faint px-4 py-3 lg:border-l lg:border-t-0">
          {props.map(([k, v]) => (
            <div key={k} className="flex min-h-9 items-center justify-between gap-3 border-b border-lining-faint text-body">
              <dt className="shrink-0 text-ink-subtle">{k}</dt>
              <dd className="min-w-0 truncate text-ink" title={v}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </MockFrame>
  );
}

export function BoardScreen() {
  const columns = boardColumns.filter((c) => c.state !== "triage");
  return (
    <MockFrame current="board" title="Board">
      <PageTitle sub="Harbor Ledger">Board</PageTitle>
      <div data-scroll-x className="min-h-0 flex-1 snap-x overflow-x-auto overflow-y-hidden scroll-quiet lg:overflow-x-hidden">
        <div className="grid h-full w-max grid-cols-[repeat(4,min(300px,82vw))] gap-3 px-4 py-3 lg:w-auto lg:grid-cols-4">
          {columns.map((c) => {
            const items = mockIssues.filter((i) => i.state === c.state);
            return (
              <section key={c.state} aria-label={c.label} className="min-w-0 snap-start overflow-y-auto border-t border-lining">
                <h2 className="flex h-9 items-center gap-2 text-body font-medium text-ink">
                  {c.label}
                  <span className="font-mono text-xs font-normal tabular-nums text-ink-subtle">{items.length}</span>
                </h2>
                <div className="space-y-2">
                  {items.map((i) => (
                    <a
                      key={i.key}
                      href="/design/mocks/issue-detail"
                      className="block rounded-sm border border-lining-faint px-3 py-2 transition-colors hover:border-lining"
                    >
                      <span className="flex items-center gap-2">
                        <IdChip>{i.key}</IdChip>
                        {i.agent ? <Glint size={12} /> : null}
                      </span>
                      <span className="mt-1 block text-body text-ink">{i.title}</span>
                    </a>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </MockFrame>
  );
}

export function RoadmapScreen() {
  return (
    <MockFrame current="roadmap" title="Roadmap">
      <PageTitle sub="Harbor Ledger">Roadmap</PageTitle>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-quiet">
        {roadmapPhases.map((p) => (
          <section key={p.id} aria-label={p.title} className="border-b border-lining-faint px-4 py-3">
            <div className="flex items-baseline gap-3">
              <h2 className="min-w-0 flex-1 truncate text-body font-medium text-ink">{p.title}</h2>
              <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">{p.target}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-ink">
                {p.done}/{p.total}
              </span>
            </div>
            <div className="mt-2 max-w-[720px]">
              <Meter done={p.done} total={p.total} />
            </div>
          </section>
        ))}
      </div>
    </MockFrame>
  );
}

export function SettingsScreen() {
  return (
    <MockFrame current="settings" title="Settings">
      <PageTitle>Settings</PageTitle>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-quiet md:grid md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings" data-scroll-x className="flex gap-1 overflow-x-auto border-b border-lining-faint px-2 py-2 md:block md:border-b-0 md:border-r">
          {settingsSections.map((s, i) => (
            <a
              key={s.name}
              href="#"
              aria-current={i === 0 ? "page" : undefined}
              className={`flex h-8 shrink-0 items-center rounded-sm px-2 text-body transition-colors ${
                i === 0 ? "bg-accent-soft text-ink" : "text-ink-subtle hover:bg-surface-2 hover:text-ink"
              }`}
            >
              {s.name}
            </a>
          ))}
        </nav>
        <div className="min-w-0 px-4 py-4">
          <div className="max-w-[560px]">
            <h2 className="text-headline font-semibold text-ink">Workspace</h2>
            <p className="mt-1 text-body text-ink-subtle">{settingsSections[0]?.detail}</p>
            <label htmlFor="ws-name" className="mt-4 block text-xs font-medium text-ink-muted">
              Name
            </label>
            <input
              id="ws-name"
              defaultValue="Acme Labs"
              className="mt-1 h-8 w-full rounded-sm border border-lining bg-surface-1 px-2.5 text-body text-ink"
            />
            <label htmlFor="ws-slug" className="mt-3 block text-xs font-medium text-ink-muted">
              Slug
            </label>
            <input
              id="ws-slug"
              defaultValue="acme-labs"
              className="mt-1 h-8 w-full rounded-sm border border-lining bg-surface-1 px-2.5 font-mono text-body text-ink"
            />
            <div className="mt-4 flex gap-2">
              <PrimaryButton>Save</PrimaryButton>
              <SecondaryButton>Cancel</SecondaryButton>
            </div>
            <ul className="mt-8 border-t border-lining-faint">
              {settingsSections.slice(1).map((s) => (
                <li key={s.name} className="flex min-h-9 items-center justify-between gap-3 border-b border-lining-faint text-body">
                  <span className="text-ink">{s.name}</span>
                  <span className="min-w-0 truncate text-xs text-ink-subtle">{s.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}
