"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  EmptyState,
  Input,
  Section,
  Select,
  Skeleton,
  SkeletonRegion,
  SkeletonRows,
  Table,
  type Column,
} from "@tallyline/silver-lining/react";
import {
  ConfirmDialog,
  ErrorLine,
  ScopeBadges,
  ScopePicker,
  SecretReveal,
  errorMessage,
  Time,
  type Scope,
} from "./ui";

interface AgentRow {
  id: string;
  name: string;
  harness: string;
}
interface KeyRow {
  id: string;
  name: string;
  scopes: string[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

const HARNESSES = ["claude-code", "codex", "cursor", "gemini-cli", "custom"];
const EXPIRY = [
  { v: "", label: "Workspace default" },
  { v: "30", label: "30 days" },
  { v: "90", label: "90 days" },
  { v: "365", label: "1 year" },
];

export function AgentsPanel({ canAdmin }: { canAdmin: boolean }) {
  const [agents, setAgents] = useState<AgentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/settings/agents");
    if (!res.ok) {
      setError(await errorMessage(res, "could not load agents"));
      setAgents([]);
      return;
    }
    setAgents(((await res.json()) as { agents: AgentRow[] }).agents);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    setPending(true);
    setError(null);
    const fd = new FormData(form);
    const res = await fetch("/api/settings/agents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: fd.get("name"), harness: fd.get("harness") }),
    });
    setPending(false);
    if (res.ok) {
      form.reset();
      await load();
    } else {
      setError(
        res.status === 409
          ? "An agent with that name already exists in this workspace."
          : await errorMessage(res, "could not create agent"),
      );
    }
  }

  return (
    <div className="grid gap-6 p-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div>
        <Section
          id="new-agent"
          className="sl-bezel-deco h-fit rounded-sm bg-surface-1 p-4"
          title="New agent identity"
          hint="An identity is who shows up in the activity feed. Give it keys to let a tool act as it. Agent keys can never approve a review or mint other credentials; only people do."
        >
          {canAdmin ? (
            <form onSubmit={create} className="mt-3 flex flex-col gap-4">
              <ErrorLine message={error} />
              <Input
                id="agent-name"
                name="name"
                label="Name (lowercase, digits, dashes)"
                required
                maxLength={80}
                pattern="[a-z0-9][a-z0-9\-]*"
                title="lowercase letters, digits and dashes"
                autoComplete="off"
              />
              <Input
                id="agent-harness"
                name="harness"
                label="Harness"
                required
                list="harness-options"
                defaultValue="claude-code"
                maxLength={80}
              />
              <datalist id="harness-options">
                {HARNESSES.map((h) => (
                  <option key={h} value={h} />
                ))}
              </datalist>
              <Button type="submit" variant="primary" disabled={pending} className="mt-1 w-full">
                {pending ? "Creating…" : "Create agent"}
              </Button>
            </form>
          ) : (
            <EmptyState
              compact
              flavor="permission"
              title="Admin required"
              reason="Creating agents and keys requires an admin."
            />
          )}
        </Section>
      </div>

      <div className="min-w-0 space-y-6">
        {agents === null && (
          <SkeletonRegion label="Loading agents">
            <div className="flex flex-col gap-3 border-t border-lining-faint pt-3">
              <Skeleton width="30%" />
              <Skeleton width="60%" />
            </div>
          </SkeletonRegion>
        )}
        {agents?.length === 0 && (
          <EmptyState
            title="No agents yet"
            reason="Create an identity, then issue it a key. New keys are read-only unless you explicitly add write."
          />
        )}
        {agents?.map((a) => (
          <AgentCard key={a.id} agent={a} canAdmin={canAdmin} />
        ))}
      </div>
    </div>
  );
}

function AgentCard({ agent, canAdmin }: { agent: AgentRow; canAdmin: boolean }) {
  const [keys, setKeys] = useState<KeyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scopes, setScopes] = useState<Scope[]>(["read"]);
  const [secret, setSecret] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<KeyRow | null>(null);
  const [rotating, setRotating] = useState<KeyRow | null>(null);
  const [grace, setGrace] = useState("0");
  const [pending, setPending] = useState(false);
  const base = `/api/settings/agents/${agent.id}/keys`;

  const load = useCallback(async () => {
    const res = await fetch(base);
    if (!res.ok) {
      setError(await errorMessage(res, "could not load keys"));
      setKeys([]);
      return;
    }
    setKeys(((await res.json()) as { keys: KeyRow[] }).keys);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  async function issue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    setPending(true);
    setError(null);
    const fd = new FormData(form);
    const days = String(fd.get("expiresInDays") ?? "");
    const res = await fetch(base, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: fd.get("name") || "default",
        scopes,
        ...(days ? { expiresInDays: Number(days) } : {}),
      }),
    });
    setPending(false);
    if (res.ok) {
      const d = (await res.json()) as { key: string };
      setSecret(d.key);
      form.reset();
      setScopes(["read"]);
      await load();
    } else {
      setError(await errorMessage(res, "could not issue key"));
    }
  }

  async function revoke(k: KeyRow) {
    setRevoking(null);
    const res = await fetch(`${base}/${k.id}`, { method: "DELETE" });
    if (res.ok) await load();
    else setError(await errorMessage(res, "could not revoke key"));
  }

  async function rotate(k: KeyRow) {
    setRotating(null);
    setError(null);
    const res = await fetch(`${base}/${k.id}/rotate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ graceSeconds: Number(grace) }),
    });
    setGrace("0");
    if (res.ok) {
      setSecret(((await res.json()) as { key: string }).key);
      await load();
    } else setError(await errorMessage(res, "could not rotate key"));
  }

  const id = `agent-${agent.id}`;
  const columns: Column<KeyRow>[] = [
    {
      key: "name",
      header: "Key",
      width: canAdmin ? "30%" : "36%",
      cell: (k) => (
        <>
          {k.name}
          <span className="ml-2 font-mono text-micro text-ink-tertiary">tly_agt_…</span>
        </>
      ),
      title: (k) => k.name,
    },
    { key: "scopes", header: "Scopes", width: "20%", cell: (k) => <ScopeBadges scopes={k.scopes} /> },
    {
      key: "expires",
      header: "Expires",
      width: "18%",
      cell: (k) => (
        <>
          <Time value={k.expiresAt} empty="never" />
          {k.expiresAt && new Date(k.expiresAt).getTime() <= Date.now() && (
            <span className="ml-1 font-mono text-micro uppercase text-ink-tertiary">expired</span>
          )}
        </>
      ),
    },
    { key: "used", header: "Last used", width: "16%", cell: (k) => <Time value={k.lastUsedAt} /> },
    ...(canAdmin
      ? [
          {
            key: "actions",
            header: "Actions",
            // two buttons: a fixed width, so they never spill under the Expires cell
            width: "9rem",
            cell: (k: KeyRow) => (
              <span className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => setRotating(k)} aria-label={`Rotate key ${k.name}`}>
                  rotate
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setRevoking(k)} aria-label={`Revoke key ${k.name}`}>
                  revoke
                </Button>
              </span>
            ),
            title: () => "",
          },
        ]
      : []),
  ];
  return (
    <Section id={id} title={agent.name} hint={<span className="font-mono uppercase tracking-wider">{agent.harness}</span>} className="sl-bezel-deco min-w-0 rounded-sm bg-surface-1 p-4">
      <ErrorLine message={error} />
      {secret && (
        <SecretReveal label="API key" value={secret} onDismiss={() => setSecret(null)} />
      )}

      <div className="mt-3">
        {keys === null ? (
          <SkeletonRegion label={`Loading keys for ${agent.name}`}>
            <SkeletonRows rows={2} columns={["30%", "20%", "18%", "16%"]} />
          </SkeletonRegion>
        ) : keys.length === 0 ? (
          <EmptyState compact title="No keys" reason="No keys issued." />
        ) : (
          <Table
            label="API keys"
            columns={columns}
            rows={keys}
            rowKey={(k) => k.id}
          />
        )}
      </div>

      {canAdmin && (
        <form onSubmit={issue} className="mt-4 border-t border-lining-faint pt-2">
          <h3 className="mt-3 text-xs font-semibold text-ink-muted">Issue a key</h3>
          <div className="mt-3 grid gap-x-3 gap-y-3 sm:grid-cols-2">
            <Input
              id={`${id}-kname`}
              name="name"
              label="Key name"
              maxLength={80}
              placeholder="laptop, ci, …"
              autoComplete="off"
            />
            <Select id={`${id}-exp`} name="expiresInDays" label="Expires">
              {EXPIRY.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <ScopePicker name={`${id}-scope`} value={scopes} onChange={setScopes} />
          <Button type="submit" disabled={pending} className="mt-4">
            {pending ? "Issuing…" : "Issue key"}
          </Button>
        </form>
      )}

      {rotating && (
        <ConfirmDialog
          title="Rotate key"
          confirmLabel="Rotate key"
          onCancel={() => {
            setRotating(null);
            setGrace("0");
          }}
          onConfirm={() => rotate(rotating)}
        >
          Issue a replacement for “{rotating.name}”. The new key is shown once.
          <div className="mt-4">
            <Select
              id={`${id}-grace`}
              label="Old key stops working"
              value={grace}
              onChange={(e) => setGrace(e.target.value)}
            >
              <option value="0">Immediately</option>
              <option value="3600">After 1 hour</option>
              <option value="86400">After 24 hours</option>
            </Select>
          </div>
        </ConfirmDialog>
      )}

      {revoking && (
        <ConfirmDialog
          title="Revoke key"
          confirmLabel="Revoke key"
          onCancel={() => setRevoking(null)}
          onConfirm={() => revoke(revoking)}
        >
          Revoke “{revoking.name}” for {agent.name}? Anything using it stops working
          immediately. This cannot be undone.
        </ConfirmDialog>
      )}
    </Section>
  );
}
