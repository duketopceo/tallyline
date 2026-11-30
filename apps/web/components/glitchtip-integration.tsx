"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Notice, Select } from "@tallyline/silver-lining/react";
import {
  buildConfigBody,
  revealFrom,
  rowsFromMap,
  type MapRow,
  type Reveal,
} from "@/lib/glitchtip-form";

export interface GlitchtipStatus {
  configured: boolean;
  enabled: boolean;
  tokenLast4: string;
  glitchtipHost: string | null;
  projectMap: Record<string, string>;
  defaultTeamKey: string | null;
  lastReceivedAt: string | null;
}

export interface TeamOption {
  key: string;
  name: string;
}

export function GlitchtipPanel({
  status,
  teams,
}: {
  status: GlitchtipStatus | null;
  teams: TeamOption[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<MapRow[]>(() => rowsFromMap(status?.projectMap));
  const [dflt, setDflt] = useState(status?.defaultTeamKey ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [copied, setCopied] = useState(false);

  function updateRow(index: number, patch: Partial<MapRow>) {
    setRows(rows.map((row, j) => (j === index ? { ...row, ...patch } : row)));
  }

  async function call(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<unknown | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/settings/glitchtip${path}`, {
        method,
        headers: { "content-type": "application/json" },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setError(data?.error?.message ?? "request failed");
        return null;
      }
      return data ?? {};
    } catch {
      setError("could not reach the server");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const built = buildConfigBody(rows, dflt);
    if (!built.ok) {
      setError(built.error);
      return;
    }
    const data = await call("PUT", "", built.body);
    if (!data) return;
    // creation answers with the one-time URL; keep it in state, not props
    const shown = revealFrom(data);
    if (shown) setReveal(shown);
    router.refresh();
  }

  async function rotate() {
    const data = await call("POST", "/rotate");
    if (!data) return;
    setReveal(revealFrom(data));
    router.refresh();
  }

  async function remove() {
    if (!confirm("Delete the GlitchTip integration? Its webhook URL stops working.")) return;
    if (await call("DELETE", "")) {
      setReveal(null);
      router.refresh();
    }
  }

  async function copy() {
    if (!reveal) return;
    try {
      await navigator.clipboard.writeText(reveal.webhookUrl);
      setCopied(true);
    } catch {
      setError("could not copy; select the URL and copy it by hand");
    }
  }

  const configured = status?.configured === true;

  return (
    <section aria-labelledby="glitchtip-heading" className="border-t border-lining-faint p-4">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 id="glitchtip-heading" className="text-sm font-semibold">
          GlitchTip
        </h2>
        <span className="font-mono text-micro text-ink-tertiary">
          {configured
            ? `${status.enabled ? "on" : "off"} · secret …${status.tokenLast4}${
                status.lastReceivedAt ? ` · last alert ${status.lastReceivedAt.slice(0, 16).replace("T", " ")}` : " · no alerts yet"
              }`
            : "not set up"}
        </span>
      </div>
      <p className="mb-3 max-w-prose text-sm text-ink-subtle">
        Alerts from GlitchTip become triage issues on the team mapped to their project.
        Point a GlitchTip alert recipient (type Webhook or Slack) at the URL shown once
        after setup.
      </p>

      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}

      {reveal && (
        <div className="mb-4 border-y border-lining-strong py-3">
          <p className="mb-2 text-sm text-ink">
            Webhook URL. It is shown once; copy it into GlitchTip now.
          </p>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Input
                readOnly
                value={reveal.webhookUrl}
                label="GlitchTip webhook URL"
                labelHidden
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
            </div>
            <Button variant="ghost" onClick={copy}>
              {copied ? "copied" : "copy"}
            </Button>
          </div>
        </div>
      )}

      <table className="mb-3 w-full max-w-xl text-sm">
        <thead>
          <tr className="border-b border-lining-faint text-left font-mono text-micro uppercase tracking-wider text-ink-tertiary">
            <th className="pb-2 font-normal">GlitchTip project</th>
            <th className="pb-2 font-normal">Team</th>
            <th className="pb-2 font-normal" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-lining-faint">
              <td className="py-2 pr-3">
                <Input
                  size="sm"
                  value={r.name}
                  label={`GlitchTip project name, row ${i + 1}`}
                  labelHidden
                  placeholder="project name"
                  onChange={(e) => updateRow(i, { name: e.target.value })}
                  className="font-mono"
                />
              </td>
              <td className="py-2 pr-3">
                <Select
                  size="sm"
                  value={r.team}
                  label={`Team for row ${i + 1}`}
                  labelHidden
                  onChange={(e) => updateRow(i, { team: e.target.value })}
                >
                  <option value="">choose team</option>
                  {teams.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.key} · {t.name}
                    </option>
                  ))}
                </Select>
              </td>
              <td className="py-2 text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  aria-label={`Remove row ${i + 1}`}
                >
                  remove
                </Button>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={3} className="py-4 text-center text-ink-tertiary">
                no projects mapped
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setRows([...rows, { name: "", team: "" }])}>
          add project
        </Button>
        <Select
          size="sm"
          value={dflt}
          label="Default team for unmapped projects"
          onChange={(e) => setDflt(e.target.value)}
        >
          <option value="">reject them</option>
          {teams.map((t) => (
            <option key={t.key} value={t.key}>
              {t.key} · {t.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={busy}>
          {configured ? "Save mapping" : "Set up GlitchTip"}
        </Button>
        {configured && (
          <>
            <Button variant="ghost" size="sm" onClick={rotate} disabled={busy}>
              rotate secret
            </Button>
            <Button variant="ghost" size="sm" onClick={remove} disabled={busy}>
              delete
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
