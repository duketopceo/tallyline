"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  EmptyState,
  Input,
  Section,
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

interface TokenRow {
  id: string;
  name: string;
  scopes: string[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

export function TokensPanel({ canAdmin }: { canAdmin: boolean }) {
  const [tokens, setTokens] = useState<TokenRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scopes, setScopes] = useState<Scope[]>(["read"]);
  const [secret, setSecret] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<TokenRow | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/settings/tokens");
    if (!res.ok) {
      setError(await errorMessage(res, "could not load tokens"));
      setTokens([]);
      return;
    }
    setTokens(((await res.json()) as { tokens: TokenRow[] }).tokens);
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
    const expires = String(fd.get("expiresAt") ?? "");
    const res = await fetch("/api/settings/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: fd.get("name"),
        scopes,
        // end of the chosen day, UTC
        ...(expires ? { expiresAt: new Date(`${expires}T23:59:59Z`).toISOString() } : {}),
      }),
    });
    setPending(false);
    if (res.ok) {
      setSecret(((await res.json()) as { token: string }).token);
      form.reset();
      setScopes(["read"]);
      await load();
    } else {
      setError(await errorMessage(res, "could not create token"));
    }
  }

  async function revoke(t: TokenRow) {
    setRevoking(null);
    const res = await fetch(`/api/settings/tokens/${t.id}`, { method: "DELETE" });
    if (res.ok) await load();
    else setError(await errorMessage(res, "could not revoke token"));
  }

  const columns: Column<TokenRow>[] = [
    { key: "name", header: "Name", width: "30%", cell: (t) => t.name },
    { key: "scopes", header: "Scopes", width: "20%", cell: (t) => <ScopeBadges scopes={t.scopes} /> },
    { key: "expires", header: "Expires", width: "18%", cell: (t) => <Time value={t.expiresAt} /> },
    { key: "used", header: "Last used", width: "18%", cell: (t) => <Time value={t.lastUsedAt} /> },
    {
      key: "actions",
      header: "Actions",
      width: "14%",
      cell: (t) => (
        <span className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setRevoking(t)} aria-label={`Revoke token ${t.name}`}>
            revoke
          </Button>
        </span>
      ),
      title: () => "",
    },
  ];

  return (
    <div className="grid gap-6 p-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <Section
        id="new-token"
        className="sl-bezel-deco h-fit rounded-sm bg-surface-1 p-4"
        title="New personal access token"
        hint="Acts as you, in this workspace, for scripts and CLIs. Prefer an agent key for automation that should be attributed to an agent."
      >
        {canAdmin ? (
          <form onSubmit={create} className="mt-3 flex flex-col gap-4">
            <ErrorLine message={error} />
            <Input
              id="tok-name"
              name="name"
              label="Name"
              required
              maxLength={120}
              placeholder="deploy script"
              autoComplete="off"
            />
            <ScopePicker name="tok-scope" value={scopes} onChange={setScopes} />
            <Input id="tok-exp" name="expiresAt" label="Expires on (optional)" type="date" />
            <Button type="submit" variant="primary" disabled={pending} className="mt-1 w-full">
              {pending ? "Creating…" : "Create token"}
            </Button>
          </form>
        ) : (
          <EmptyState
            compact
            flavor="permission"
            title="Admin required"
            reason="Creating tokens requires an admin."
          />
        )}
        {secret && (
          <SecretReveal label="token" value={secret} onDismiss={() => setSecret(null)} />
        )}
      </Section>

      <Section id="your-tokens" title="Your tokens" className="sl-bezel-deco min-w-0 rounded-sm bg-surface-1 p-4">
        {!canAdmin && <ErrorLine message={error} />}
        {tokens === null ? (
          <div className="mt-3">
            <SkeletonRegion label="Loading tokens">
              <SkeletonRows rows={3} columns={["30%", "20%", "18%", "16%"]} />
            </SkeletonRegion>
          </div>
        ) : tokens.length === 0 ? (
          <EmptyState compact title="No tokens" reason="No tokens yet." />
        ) : (
          <div className="mt-3">
            <Table label="Your personal access tokens" columns={columns} rows={tokens} rowKey={(t) => t.id} />
          </div>
        )}
      </Section>

      {revoking && (
        <ConfirmDialog
          title="Revoke token"
          confirmLabel="Revoke token"
          onCancel={() => setRevoking(null)}
          onConfirm={() => revoke(revoking)}
        >
          Revoke “{revoking.name}”? Anything using it stops working immediately.
        </ConfirmDialog>
      )}
    </div>
  );
}
