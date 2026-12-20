"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, EmptyState, Input, Notice, Select } from "@tallyline/silver-lining/react";

export interface GithubRepoRow {
  id: string;
  fullName: string;
  installationId: number | null;
  enabled: boolean;
  projectId?: string | null;
}

export interface ProjectOption {
  id: string;
  name: string;
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchProject(fullName: string, projects: ProjectOption[]): ProjectOption | undefined {
  const short = fullName.split("/")[1] ?? fullName;
  const norm = normalizeName(short);
  if (!norm) return undefined;
  const exactMatches = projects.filter((p) => normalizeName(p.name) === norm);
  if (exactMatches.length === 1) return exactMatches[0];
  if (exactMatches.length > 1) return undefined;
  // Handle Pace-Server -> Pace and similar repo-suffix conventions when unambiguous.
  const stripped = norm.replace(/server$/, "");
  if (stripped && stripped !== norm) {
    const matches = projects.filter((p) => normalizeName(p.name) === stripped);
    if (matches.length === 1) return matches[0];
  }
  return undefined;
}

export function GithubRepoPanel({
  repos,
  installed,
  installUrl,
  projects = [],
}: {
  repos: GithubRepoRow[];
  installed: boolean;
  installUrl: string | null;
  projects?: ProjectOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? repos.filter((r) => r.fullName.toLowerCase().includes(q))
      : repos;
    return [...filtered].sort(
      (a, b) => Number(b.enabled) - Number(a.enabled) || a.fullName.localeCompare(b.fullName),
    );
  }, [repos, query]);

  const autoCandidates = useMemo(
    () =>
      repos
        .map((repo) => ({ repo, project: matchProject(repo.fullName, projects) }))
        .filter((x): x is { repo: GithubRepoRow; project: ProjectOption } => Boolean(x.project))
        .filter(({ repo }) => !repo.enabled || !repo.projectId),
    [repos, projects],
  );

  const enabledCount = repos.filter((r) => r.enabled).length;

  async function postRepo(body: Record<string, unknown>) {
    return fetch("/api/settings/github/repos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async function setEnabled(repo: GithubRepoRow, next: boolean) {
    setBusy(repo.id);
    setError(null);
    setNotice(null);
    try {
      const res = await postRepo({
        fullName: repo.fullName,
        action: next ? "connect" : "disconnect",
      });
      if (res.ok) {
        router.refresh();
      } else {
        const d = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(d?.error?.message ?? `could not ${next ? "connect" : "disconnect"} ${repo.fullName}`);
      }
    } catch {
      setError(`could not ${next ? "connect" : "disconnect"} ${repo.fullName}`);
    } finally {
      setBusy(null);
    }
  }

  async function setProject(repo: GithubRepoRow, projectId: string) {
    setBusy(repo.id);
    setError(null);
    setNotice(null);
    try {
      const res = await postRepo({
        fullName: repo.fullName,
        action: "project",
        projectId: projectId || null,
      });
      if (res.ok) {
        router.refresh();
      } else {
        setError(`could not set the project for ${repo.fullName}`);
      }
    } catch {
      setError(`could not set the project for ${repo.fullName}`);
    } finally {
      setBusy(null);
    }
  }

  async function syncRoadmap(repo: GithubRepoRow) {
    setBusy(repo.id);
    setError(null);
    setNotice(null);
    try {
      const res = await postRepo({ fullName: repo.fullName, action: "sync", enabled: true });
      if (!res.ok) {
        const d = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(d?.error?.message ?? `could not enable roadmap sync for ${repo.fullName}`);
        return;
      }
      const resyncRes = await postRepo({ fullName: repo.fullName, action: "resync" });
      if (!resyncRes.ok) {
        const d = (await resyncRes.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(d?.error?.message ?? `could not queue roadmap sync for ${repo.fullName}`);
        router.refresh();
        return;
      }
      setNotice(`Queued roadmap sync for ${repo.fullName}.`);
      router.refresh();
    } catch {
      setError(`could not sync roadmap for ${repo.fullName}`);
    } finally {
      setBusy(null);
    }
  }

  async function autoAttachAll() {
    if (autoCandidates.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setError(null);
    setNotice(null);
    let attached = 0;
    const failed: string[] = [];
    for (const { repo, project } of autoCandidates) {
      try {
        if (!repo.enabled) {
          const c = await postRepo({ fullName: repo.fullName, action: "connect" });
          if (!c.ok) {
            failed.push(repo.fullName);
            continue;
          }
        }
        if (!repo.projectId) {
          const l = await postRepo({ fullName: repo.fullName, action: "project", projectId: project.id });
          if (!l.ok) {
            failed.push(repo.fullName);
            continue;
          }
        }
        const s = await postRepo({ fullName: repo.fullName, action: "sync", enabled: true });
        if (!s.ok) {
          failed.push(`${repo.fullName} (sync)`);
          continue;
        }
        const r = await postRepo({ fullName: repo.fullName, action: "resync" });
        if (!r.ok) {
          failed.push(`${repo.fullName} (sync)`);
          continue;
        }
        attached += 1;
      } catch {
        failed.push(repo.fullName);
      }
    }
    setBulkBusy(false);
    router.refresh();
    if (failed.length > 0) {
      setError(`Attached ${attached}, failed on: ${failed.join(", ")}`);
    } else {
      setNotice(`Attached and queued sync for ${attached} ${attached === 1 ? "repository" : "repositories"}.`);
    }
  }

  if (!installed && repos.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          compact
          title="GitHub is not connected"
          reason="GitHub is not connected."
          action={
            installUrl ? (
              <span className="text-sm text-ink-subtle">
                <a href={installUrl} className="text-accent hover:text-accent-hover">
                  Install the GitHub App ↗
                </a>{" "}
                to link repositories for two-way issue sync.
              </span>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="p-4">
      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}
      {notice && (
        <div className="mb-3">
          <Notice tone="healthy" title={notice} />
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="w-64">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter repositories…"
            label="Filter repositories"
            labelHidden
          />
        </div>
        <span className="font-mono text-micro tabular-nums text-ink-tertiary">
          {enabledCount} connected · {repos.length} available
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {autoCandidates.length > 0 && (
            <Button
              variant="primary"
              size="sm"
              loading={bulkBusy}
              loadingLabel="Attaching"
              onClick={() => void autoAttachAll()}
            >
              Auto-attach matching ({autoCandidates.length})
            </Button>
          )}
          {installUrl && (
            <a
              href={installUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-accent hover:text-accent-hover hover:underline"
            >
              Add repos in GitHub ↗
            </a>
          )}
        </div>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-lining-faint text-left font-mono text-micro uppercase tracking-wider text-ink-tertiary">
            <th className="pb-2 font-normal">Repository</th>
            <th className="pb-2 font-normal">Sync</th>
            <th className="pb-2 font-normal">Project</th>
            <th className="pb-2 font-normal" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-lining-faint">
              <td className="py-2.5 pr-4 font-mono text-body text-ink">
                {r.fullName}
              </td>
              <td className="py-2.5 pr-4">
                <span
                  className={`font-mono text-micro uppercase tracking-wider ${
                    r.enabled ? "text-accent" : "text-ink-tertiary"
                  }`}
                >
                  {r.enabled ? "on" : "off"}
                </span>
              </td>
              <td className="py-2.5 pr-4">
                <Select
                  size="sm"
                  label={`Project for ${r.fullName}`}
                  labelHidden
                  value={r.projectId ?? ""}
                  disabled={busy === r.id || bulkBusy}
                  onChange={(e) => setProject(r, e.target.value)}
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </td>
              <td className="py-2.5 text-right">
                <div className="flex items-center justify-end gap-1">
                  {r.enabled && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void syncRoadmap(r)}
                      disabled={busy === r.id || bulkBusy}
                    >
                      Sync roadmap
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEnabled(r, !r.enabled)}
                    disabled={busy === r.id || bulkBusy}
                  >
                    {r.enabled ? "disconnect" : "connect"}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="py-6 text-center text-ink-tertiary">
                no repositories match
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
