"use client";

import { useRouter } from "next/navigation";
import { Button, Input, Select, Textarea } from "@tallyline/silver-lining/react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const DRAFT_KEY = "dok:quick-create-draft";
const DRAFT_DELAY_MS = 2000;

interface Draft {
  title: string;
  description: string;
  priority: string;
}

const EMPTY: Draft = { title: "", description: "", priority: "none" };

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    // corrupt draft — start clean
  }
  return EMPTY;
}

export function QuickCreateDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const open = true;
  const setOpen = (v: boolean) => { if (!v) onClose(); };
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [restored, setRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(null);

  useEffect(() => {
    setDraft(loadDraft());
    setRestored(localStorage.getItem(DRAFT_KEY) !== null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (open) titleRef.current?.focus();
  }, [open]);

  const update = useCallback((patch: Partial<Draft>) => {
    setDraft((d) => {
      const next = { ...d, ...patch };
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        if (next.title || next.description) {
          localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
        } else {
          localStorage.removeItem(DRAFT_KEY);
        }
      }, DRAFT_DELAY_MS);
      return next;
    });
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/issues", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: draft.title.trim(),
        description: draft.description || undefined,
        priority: draft.priority,
        state: "triage",
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(body?.error?.message ?? "failed to create issue");
      setSubmitting(false);
      return;
    }
    localStorage.removeItem(DRAFT_KEY);
    setDraft(EMPTY);
    setSubmitting(false);
    setOpen(false);
    router.refresh();
  }

  return (
    <div
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-start justify-center bg-overlay pt-[15vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick create issue"
        className="sl-glass-overlay sl-bezel-deco relative w-full max-w-lg overflow-hidden rounded-md max-sm:mx-2"
      >
      <form
        onSubmit={submit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void submit(e);
          }
        }}
      >
        <div className="flex items-center justify-between border-b border-[var(--sl-gold-hairline)] px-4 py-2.5">
          <span className="font-mono text-micro uppercase tracking-wider text-ink-tertiary">
            New issue → triage
          </span>
          {restored && (
            <span className="font-mono text-micro text-attention">
              draft restored
            </span>
          )}
        </div>
        <div className="space-y-3 px-4 py-4">
          <Input
            ref={titleRef}
            label="Issue title"
            labelHidden
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="Issue title"
            required
          />
          <Textarea
            label="Description (optional)"
            labelHidden
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
            placeholder="Description (optional)"
            rows={3}
            className="resize-none"
          />
          <Select
            label="Priority"
            labelHidden
            value={draft.priority}
            onChange={(e) => update({ priority: e.target.value })}
          >
            <option value="none">No priority</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </div>
        {error && (
          <p
            className="border-t border-l-2 border-lining-faint border-l-urgent px-4 py-2 text-body text-urgent"
            role="alert"
          >
            {error} — check your connection and retry.
          </p>
        )}
        <div className="flex items-center justify-between border-t border-[var(--sl-gold-hairline)] px-4 py-2.5">
          <span className="font-mono text-micro uppercase tracking-[0.08em] text-ink-tertiary">
            <kbd>⌘⏎</kbd> create · <kbd>esc</kbd> close · draft auto-saves
          </span>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!draft.title.trim()}
            loading={submitting}
            loadingLabel="Creating…"
            className="focus-visible:-outline-offset-2"
          >
            Create issue
          </Button>
        </div>
      </form>
      </div>
    </div>
  );
}
