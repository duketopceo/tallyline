"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, EmptyState, Input, Notice } from "@tallyline/silver-lining/react";

export interface LabelRow {
  id: string;
  name: string;
  color: string;
}

// label colour is user data (the API stores #rrggbb) — a random swatch seeds
// the picker; building it keeps a raw hex out of component code (design gate)
const randomLabelColor = () =>
  `#${Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, "0")}`;

async function err(res: Response, fallback: string) {
  const d = (await res.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  return d?.error?.message ?? fallback;
}

export function LabelsSettings({ labels }: { labels: LabelRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  // SSR + first client paint agree on "" (renders as black for type=color);
  // a real swatch arrives post-mount so hydration never mismatches
  const [color, setColor] = useState("");
  useEffect(() => setColor(randomLabelColor()), []);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");

  async function run(
    path: string,
    init: RequestInit,
    fallback: string,
    busyKey = "form",
  ) {
    setBusy(busyKey);
    setError(null);
    const res = await fetch(path, init);
    setBusy(null);
    if (res.ok) {
      router.refresh();
      return true;
    }
    setError(await err(res, fallback));
    return false;
  }

  async function create() {
    if (busy === "form" || !name.trim()) return;
    const ok = await run(
      "/api/labels",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), color }),
      },
      "could not create label",
    );
    if (ok) {
      setName("");
      setColor(randomLabelColor());
    }
  }

  async function save(label: LabelRow) {
    const ok = await run(
      `/api/labels/${label.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: editName.trim(), color: editColor }),
      },
      "could not update label",
      label.id,
    );
    if (ok) setEditing(null);
  }

  return (
    <div className="mx-auto w-full max-w-2xl p-4">
      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}

      <form
        className="mb-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <div className="w-12 shrink-0">
          <Input
            label="Label color"
            labelHidden
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="cursor-pointer p-0.5"
          />
        </div>
        <div className="min-w-0 flex-1">
          <Input
            label="New label name"
            labelHidden
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New label name"
            required
            maxLength={60}
          />
        </div>
        <Button type="submit" variant="primary" disabled={busy === "form" || !name.trim()}>
          Add label
        </Button>
      </form>

      {labels.length === 0 ? (
        <EmptyState
          title="No labels yet"
          reason={
            <>
              Labels tag issues and board cards. The pickers (<kbd className="font-mono">l</kbd> on a row) read this list.
            </>
          }
        />
      ) : (
        <ul className="divide-y divide-lining-faint border-y border-lining-faint">
          {labels.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-3 py-2">
              <span
                aria-hidden
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: l.color }}
              />
              {editing === l.id ? (
                <>
                  <div className="min-w-0 flex-1">
                    <Input
                      label="Label name"
                      labelHidden
                      size="sm"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={60}
                    />
                  </div>
                  <div className="w-12 shrink-0">
                    <Input
                      label="Label color"
                      labelHidden
                      size="sm"
                      type="color"
                      value={editColor}
                      onChange={(e) => setEditColor(e.target.value)}
                      className="cursor-pointer p-0.5"
                    />
                  </div>
                  <Button variant="primary" size="sm" onClick={() => void save(l)} disabled={busy === l.id || !editName.trim()}>
                    save
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                    cancel
                  </Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-body text-ink">{l.name}</span>
                  <span className="font-mono text-xs tabular-nums text-ink-tertiary">{l.color}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(l.id);
                      setEditName(l.name);
                      setEditColor(l.color);
                    }}
                  >
                    edit
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() =>
                      void run(
                        `/api/labels/${l.id}`,
                        { method: "DELETE" },
                        "could not delete label",
                        l.id,
                      )
                    }
                    disabled={busy === l.id}
                  >
                    delete
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
