import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";
import { Avatar, Glint, Kbd, Skeleton, StateDot, StatePill, StreamIndicator } from "@/components/app/ui";
import { ProjectTabs } from "@/components/follow/project-tabs";
import { StreamStatus } from "@/components/follow/stream-status";
import { HeaderSkeleton, ListSkeleton } from "@/components/app/skeletons";
import { ModalFrame, PeekFrame } from "@/components/app/dialog-frames";
import { ConfirmDialog, UndoToast } from "@/components/settings/ui";

describe("state helpers delegate to the kit", () => {
  it("ErrorState renders the kit panel with a retry link", () => {
    const html = renderToStaticMarkup(<ErrorState title="Cycles did not load" detail="The API did not answer." actionLabel="Retry" actionHref="/cycle" />);
    expect(html).toContain('data-sl-control="error-state"');
    expect(html).toContain('href="/cycle"');
    expect(html).toContain("The API did not answer.");
  });

  it("ErrorState renders a retry button when given a callback", () => {
    const html = renderToStaticMarkup(<ErrorState title="t" detail="d" actionLabel="Retry" onAction={() => undefined} />);
    expect(html).toContain("<button");
  });

  it("EmptyState renders the kit empty state with the brand mark", () => {
    const html = renderToStaticMarkup(<EmptyState title="Triage is clear" detail="Nothing waiting." />);
    expect(html).toContain('data-sl-control="empty-state"');
    expect(html).toContain("Triage is clear");
  });

  it("LoadingState is an aria-busy skeleton region, never a spinner", () => {
    const html = renderToStaticMarkup(<LoadingState label="loading roadmap…" />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-sl-control="skeleton-rows"');
    expect(html).not.toMatch(/spin/i);
  });
});


describe("Art Deco shell atoms and glass frames", () => {
  it("maps in_review to platinum-toned geometric state indicators", () => {
    const dot = renderToStaticMarkup(<StateDot state="in_review" />);
    expect(dot).toContain('role="img"');
    expect(dot).toContain('aria-label="In review"');
    expect(dot).toContain("text-ink-muted");
    expect(dot).not.toContain("text-accent");
    expect(dot).toContain("<svg");

    const pill = renderToStaticMarkup(<StatePill state="in_review" />);
    expect(pill).toContain("border-lining-bright");
    expect(pill).toContain("text-ink-muted");
    expect(pill).toContain("<svg");
    expect(pill).not.toContain("border-accent");
  });

  it("renders the gold glint and distinguishes agent and human avatars", () => {
    const glint = renderToStaticMarkup(<Glint label="" />);
    expect(glint).toContain("fill-accent");
    expect(glint).toContain('aria-hidden="true"');
    expect(glint).not.toContain("role=");

    const agent = renderToStaticMarkup(<Avatar actor={{ kind: "agent", id: "a1", name: "Scout", initials: "S" }} />);
    expect(agent).toContain('aria-label="Scout, agent"');
    expect(agent).toContain("rounded-xs");
    expect(agent).toContain('aria-hidden="true"');

    const human = renderToStaticMarkup(<Avatar actor={{ kind: "human", id: "u1", name: "Ada Lovelace", initials: "AL" }} />);
    expect(human).toContain('data-glyph="AL"');
    expect(human).toContain("rounded-full");
  });

  it("uses monospaced uppercase keycaps and gold sheen skeletons", () => {
    const kbd = renderToStaticMarkup(<Kbd>Esc</Kbd>);
    expect(kbd).toContain("font-mono");
    expect(kbd).toContain("uppercase");
    expect(kbd).toContain("tracking-[0.08em]");

    const skeleton = renderToStaticMarkup(<Skeleton className="h-3" />);
    expect(skeleton).toContain("sl-sheen-gold");
    expect(skeleton).toContain("motion-safe:animate-pulse");
  });

  it("keeps skeletons on the sticky glass chrome geometry", () => {
    const header = renderToStaticMarkup(<HeaderSkeleton title="Board" />);
    expect(header).toContain("sl-glass-chrome");
    expect(header).toContain("border-[var(--sl-gold-hairline)]");
    expect(header).toContain("font-display");

    const list = renderToStaticMarkup(<ListSkeleton title="Issues" rows={2} />);
    expect(list).toContain('aria-label="Loading Issues"');
    expect(list.match(/sl-sheen-gold/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("matches lazy modal and peek frames to their glass surfaces", () => {
    const palette = renderToStaticMarkup(<ModalFrame />);
    expect(palette).toContain("sl-glass-overlay");
    expect(palette).toContain("sl-bezel-deco");
    expect(palette).toContain("max-w-[640px]");

    const form = renderToStaticMarkup(<ModalFrame variant="form" />);
    expect(form).toContain("max-w-lg");

    const peek = renderToStaticMarkup(<PeekFrame />);
    expect(peek).toContain("peek-surface");
    expect(peek).toContain("sl-glass-overlay");
    expect(peek).toContain("--peek-w");
  });

  it("unifies SSE states behind one gold-ringed indicator", () => {
    const live = renderToStaticMarkup(<StreamIndicator state="live" />);
    expect(live).toContain('data-sl-control="stream-indicator"');
    expect(live).toContain('data-stream-state="live"');
    expect(live).toContain("bg-healthy");
    expect(live).toContain("border-accent/40");
    expect(live).toContain("border-[var(--sl-gold-hairline)]");
    expect(live).toContain("Live");

    const connecting = renderToStaticMarkup(<StreamIndicator state="connecting" />);
    expect(connecting).toContain("bg-neutral");
    expect(connecting).toContain("Connecting");

    const reconnecting = renderToStaticMarkup(
      <StreamStatus state="reconnecting" fetchedAt={null} now={0} busy={false} onRefresh={() => undefined} />,
    );
    expect(reconnecting).toContain('data-stream-state="reconnecting"');
    expect(reconnecting).toContain("bg-attention");
    expect(reconnecting).toContain("Reconnecting");
    expect(reconnecting).not.toContain("role=\"progressbar\"");
  });

  it("marks the active project tab with a glowing gold underline", () => {
    const html = renderToStaticMarkup(<ProjectTabs projectId="p1" current="follow" canAdmin />);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("sl-sheen-gold");
    expect(html).toContain("bg-accent");
    expect(html).toContain("bg-accent/20");
    expect(html).not.toContain("border-b-2");
  });

  it("frames confirm and undo surfaces without altering their contracts", () => {
    const confirm = renderToStaticMarkup(
      <ConfirmDialog title="Delete token?" confirmLabel="delete" onConfirm={() => undefined} onCancel={() => undefined}>
        <p>This cannot be undone.</p>
      </ConfirmDialog>,
    );
    expect(confirm).toContain('role="dialog"');
    expect(confirm).toContain('aria-modal="true"');
    expect(confirm).toContain("sl-glass-overlay");
    expect(confirm).toContain("bg-overlay");

    const undo = renderToStaticMarkup(<UndoToast message="Token revoked" onUndo={() => undefined} />);
    expect(undo).toContain('role="status"');
    expect(undo).toContain("sl-glass-popover");
  });
});
