"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, EmptyState, IconButton, Input, Notice, Select } from "@tallyline/silver-lining/react";
import { ProjectIcon } from "@/components/project-icon";
import { isPublicLogoUrl, normalizeLogoInput } from "@/lib/project-logo";

export interface ProjectRow {
  id: string;
  name: string;
  status: string;
  description: string | null;
  iconUrl?: string | null;
  startDate: string | null;
  targetDate: string | null;
}

const STATUSES = [
  "backlog",
  "planned",
  "started",
  "paused",
  "completed",
  "canceled",
] as const;

async function err(res: Response, fallback: string) {
  const d = (await res.json().catch(() => null)) as {
    error?: { message?: unknown };
  } | null;
  const message = d?.error?.message;
  // validation failures come back as an issue array; never show raw JSON
  if (typeof message === "string" && message) return message;
  if (res.status === 400) return "That value was not accepted. Use a public https URL for the logo.";
  return fallback;
}

export function ProjectsSettings({ projects }: { projects: ProjectRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  // a row's logo field is open only while it is being edited
  const [logoEdit, setLogoEdit] = useState<string | null>(null);
  const [logoDraft, setLogoDraft] = useState<Record<string, string>>({});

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
      "/api/projects",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
        }),
      },
      "could not create project",
    );
    if (ok) {
      setName("");
      setDescription("");
    }
  }

  async function setStatus(p: ProjectRow, status: string) {
    await run(
      `/api/projects/${p.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      },
      "could not update project",
      p.id,
    );
  }

  async function saveLogo(p: ProjectRow) {
    if (busy === p.id) return;
    const draft = (logoDraft[p.id] ?? "").trim();
    let iconUrl: string | null = null;
    if (draft) {
      iconUrl = normalizeLogoInput(draft);
      if (!iconUrl || !isPublicLogoUrl(iconUrl)) {
        setError("Use an https URL for the logo, e.g. https://example.com/logo.svg");
        return;
      }
    }
    const ok = await run(
      `/api/projects/${p.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ iconUrl }),
      },
      "could not update the logo",
      p.id,
    );
    if (ok) {
      setLogoEdit(null);
      setLogoDraft((d) => {
        const next = { ...d };
        delete next[p.id];
        return next;
      });
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl p-4">
      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}

      <form
        className="mb-4 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Input
              label="New project name"
              labelHidden
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New project name"
              required
              maxLength={200}
            />
          </div>
          <Button type="submit" variant="primary" disabled={busy === "form" || !name.trim()}>
            Add project
          </Button>
        </div>
        <Input
          label="Description (optional)"
          labelHidden
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (optional)"
        />
      </form>

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          reason="Projects group issues across cycles. Set one from an issue's property rail."
        />
      ) : (
        <>
          <p className="mb-2 text-xs text-ink-subtle">
            Click a project&apos;s logo to add or change it.
          </p>
        <ul className="divide-y divide-lining-faint border-y border-lining-faint">
          {projects.map((p) => (
            <li key={p.id} className="px-3 py-2">
              <div className="flex items-center gap-3">
                <IconButton
                  size="sm"
                  label={`Logo for ${p.name}`}
                  title={p.iconUrl ? "Change logo" : "Add a logo"}
                  aria-expanded={logoEdit === p.id}
                  icon={<ProjectIcon name={p.name} iconUrl={p.iconUrl} size={20} />}
                  onClick={() => {
                    setLogoEdit((cur) => (cur === p.id ? null : p.id));
                    setLogoDraft((d) =>
                      p.id in d ? d : { ...d, [p.id]: p.iconUrl ?? "" },
                    );
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink" title={p.name}>
                    {p.name}
                  </span>
                  {p.description && (
                    <span className="block truncate text-xs text-ink-subtle" title={p.description}>
                      {p.description}
                    </span>
                  )}
                </span>
                {p.targetDate && (
                  <span className="shrink-0 font-mono text-xs tabular-nums text-ink-tertiary">
                    → {new Date(p.targetDate).toLocaleDateString()}
                  </span>
                )}
                <div className="w-32 shrink-0">
                  <Select
                    label={`Status for ${p.name}`}
                    labelHidden
                    size="sm"
                    value={p.status}
                    onChange={(e) => void setStatus(p, e.target.value)}
                    disabled={busy === p.id}
                    className="font-mono"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() =>
                    void run(
                      `/api/projects/${p.id}`,
                      { method: "DELETE" },
                      "could not delete project",
                      p.id,
                    )
                  }
                  disabled={busy === p.id}
                >
                  delete
                </Button>
              </div>
              {logoEdit === p.id && (
                <form
                  className="mt-2 flex items-center gap-2 pl-8"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveLogo(p);
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <Input
                      label={`Logo URL for ${p.name}`}
                      labelHidden
                      size="sm"
                      value={logoDraft[p.id] ?? ""}
                      onChange={(e) =>
                        setLogoDraft((d) => ({ ...d, [p.id]: e.target.value }))
                      }
                      placeholder="https://example.com/logo.svg"
                      autoFocus
                      spellCheck={false}
                      className="font-mono"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="sm" disabled={busy === p.id}>
                    Save
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setLogoEdit(null)}>
                    Cancel
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
        </>
      )}
    </div>
  );
}
