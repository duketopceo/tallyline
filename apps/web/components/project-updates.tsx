"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, EmptyState, Select, Textarea } from "@tallyline/silver-lining/react";
import {
  HEALTH_META,
  UPDATE_HEALTH,
  type UpdateHealth,
} from "@/lib/project-updates";

interface Draft {
  suggestedHealth: UpdateHealth;
  body: string;
  empty: boolean;
}

// Composer for a project's status feed. Posts through the same-origin bridge
// and refreshes the server-rendered feed; errors stay visible.
export function ProjectUpdateComposer({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [health, setHealth] = useState<UpdateHealth>("on_track");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string; empty?: boolean } | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);

  useEffect(() => {
    fetch("/api/llm-status")
      .then((r) => r.json())
      .then((d: { enabled?: boolean }) => setAiEnabled(!!d.enabled))
      .catch(() => {});
  }, []);

  // S3-U4b: the same facts draft, reworded by the workspace's AI provider.
  // The API refuses a rewording that drops done or blocked work.
  async function polish() {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/updates/polish`, { method: "POST" });
      const draft = (await res.json().catch(() => null)) as (Draft & { polished?: boolean; error?: { message?: string } }) | null;
      if (!res.ok || !draft) {
        setStatus({ ok: false, text: draft?.error?.message ?? "The polished draft did not load. Nothing was changed." });
      } else if (draft.empty) {
        setStatus({ ok: true, empty: true, text: "No activity since the last update, so there is nothing to draft." });
      } else {
        setHealth(draft.suggestedHealth);
        setBody(draft.body);
        setStatus({ ok: true, text: "Polished draft loaded. Check it against the facts before posting." });
      }
    } catch {
      setStatus({ ok: false, text: "The polished draft did not load. Nothing was changed." });
    } finally {
      setBusy(false);
    }
  }

  async function prefill() {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/updates`);
      const draft = (await res.json().catch(() => null)) as Draft | null;
      if (!res.ok || !draft) {
        setStatus({ ok: false, text: "The draft did not load. Nothing was changed." });
      } else if (draft.empty) {
        setStatus({ ok: true, empty: true, text: "No activity since the last update, so there is nothing to draft." });
      } else {
        setHealth(draft.suggestedHealth);
        setBody(draft.body);
        setStatus({ ok: true, text: "Draft loaded. Edit it before posting." });
      }
    } catch {
      setStatus({ ok: false, text: "The draft did not load. Nothing was changed." });
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/updates`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ health, body: body.trim() }),
      });
      if (!res.ok) {
        setStatus({ ok: false, text: `The update was not posted (${res.status}). Your text is still here.` });
        return;
      }
      setBody("");
      setStatus({ ok: true, text: "Update posted." });
      router.refresh();
    } catch {
      setStatus({ ok: false, text: "The update was not posted. Your text is still here." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex flex-col gap-3 border-t border-[var(--sl-gold-hairline)] pt-3" aria-label="Post a status update">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Health" value={health} onChange={(e) => setHealth(e.target.value as UpdateHealth)} disabled={busy}>
          {UPDATE_HEALTH.map((h) => (
            <option key={h} value={h}>{HEALTH_META[h].label}</option>
          ))}
        </Select>
        <Button onClick={() => void prefill()} disabled={busy}>
          Draft from activity
        </Button>
        {aiEnabled && (
          <Button onClick={() => void polish()} disabled={busy}>
            Polish with AI
          </Button>
        )}
      </div>
      <Textarea
        label="Update (markdown)"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        readOnly={busy}
        rows={5}
        maxLength={20_000}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void submit();
          }
        }}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || !body.trim()}>
          Post update
        </Button>
        <div role="status" aria-live="polite" className={`text-xs ${status && !status.ok ? "text-attention" : "text-ink-subtle"}`}>
          {status?.empty ? <EmptyState compact title="Nothing to draft" reason={status.text} /> : status?.text ?? ""}
        </div>
      </div>
    </form>
  );
}
