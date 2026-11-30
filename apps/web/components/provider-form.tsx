"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, EmptyState, Input, Notice, Row, Section, Select } from "@tallyline/silver-lining/react";
import { apiFailure, isSecretsKeyMissing, type ApiFailure } from "@/lib/secrets-key";
import { SecretsKeyCallout } from "@/components/settings/secrets-key-callout";

export interface ProviderRow {
  id?: string;
  key: string;
  type: "github" | "google" | "oidc";
  label: string;
  clientId?: string;
  issuer?: string | null;
  scopes?: string[];
  source: "env" | "db";
  hasSecret?: boolean;
  envShadowed?: boolean;
}

const TYPE_DEFAULTS: Record<string, { issuer?: string; scopes?: string }> = {
  github: {},
  google: { issuer: "https://accounts.google.com" },
  oidc: {},
};

export function ProviderPanel({ providers }: { providers: ProviderRow[] }) {
  const router = useRouter();
  const [type, setType] = useState<string>("github");
  const [pending, setPending] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProviderRow | null>(null);
  const [editing, setEditing] = useState<ProviderRow | null>(null);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setFailure(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/settings/providers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        key: fd.get("key"),
        type: fd.get("type"),
        label: fd.get("label"),
        clientId: fd.get("clientId"),
        clientSecret: fd.get("clientSecret"),
        ...(fd.get("issuer") ? { issuer: fd.get("issuer") } : {}),
        scopes: String(fd.get("scopes") ?? "")
          .split(/[\s,]+/)
          .filter(Boolean),
      }),
    });
    setPending(false);
    if (res.ok) {
      (e.target as HTMLFormElement).reset();
      router.refresh();
    } else {
      setFailure(await apiFailure(res, "could not add provider"));
    }
  }

  async function test(p: ProviderRow) {
    if (!p.id) return;
    setTesting(p.id);
    const res = await fetch(`/api/settings/providers/${p.id}/test`, {
      method: "POST",
    });
    const d = (await res.json().catch(() => null)) as {
      ok?: boolean;
      status?: number;
      error?: { message?: string };
    } | null;
    setTesting(null);
    setTestResult((m) => ({
      ...m,
      [p.id!]: res.ok && d?.ok
        ? `reachable (HTTP ${d.status ?? "?"})`
        : (d?.error?.message ?? `HTTP ${res.status}`),
    }));
  }

  async function remove(p: ProviderRow) {
    setConfirmDelete(null);
    const res = await fetch(`/api/settings/providers/${p.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      router.refresh();
    } else {
      setFailure(await apiFailure(res, "could not delete provider"));
    }
  }

  async function saveEdit(e: React.FormEvent<HTMLFormElement>, p: ProviderRow) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    const fd = new FormData(e.currentTarget);
    const res = await fetch(`/api/settings/providers/${p.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        label: fd.get("label"),
        clientId: fd.get("clientId"),
        ...(fd.get("clientSecret") ? { clientSecret: fd.get("clientSecret") } : {}),
        ...(fd.get("issuer") ? { issuer: fd.get("issuer") } : {}),
      }),
    });
    setPending(false);
    if (res.ok) {
      setEditing(null);
      router.refresh();
    } else {
      setFailure(await apiFailure(res, "could not update provider"));
    }
  }

  const dbRows = providers.filter((p) => p.source === "db" && !p.envShadowed);
  const lastDbProvider = dbRows.length === 1 && providers.every((p) => p.source === "db" || p.envShadowed);

  return (
    <div className="grid gap-6 p-4 lg:grid-cols-2">
      <form onSubmit={create}>
        <Section
          title="Add provider"
          hint="Instance-wide sign-in. Env-defined providers take precedence over the same key."
        >
          {isSecretsKeyMissing(failure) ? (
            <div className="mt-3">
              <SecretsKeyCallout />
            </div>
          ) : (
            failure && (
              <div className="mt-3">
                <Notice tone="error" title={failure.message} />
              </div>
            )
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Input
              id="p-key"
              name="key"
              label="Key"
              required
              pattern="[a-z0-9-]+"
              placeholder="corpidp"
            />
            <Select
              id="p-type"
              name="type"
              label="Type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="github">github</option>
              <option value="google">google</option>
              <option value="oidc">oidc</option>
            </Select>
          </div>

          <div className="mt-4">
            <Input id="p-label" name="label" label="Label (login button text)" required placeholder="Company SSO" />
          </div>

          {(type === "oidc" || type === "google") && (
            <div className="mt-4">
              <Input
                id="p-issuer"
                name="issuer"
                label="Issuer (https, discovery-enabled)"
                required={type === "oidc"}
                defaultValue={TYPE_DEFAULTS[type]?.issuer ?? ""}
                placeholder="https://idp.example.com"
              />
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Input id="p-cid" name="clientId" label="Client ID" required />
            <Input id="p-secret" name="clientSecret" label="Client secret" type="password" required />
          </div>

          {type === "oidc" && (
            <div className="mt-4">
              <Input
                id="p-scopes"
                name="scopes"
                label="Extra scopes (space-separated; openid is always requested)"
                placeholder="email profile"
              />
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={pending}
            loadingLabel="Saving…"
            className="mt-5 w-full"
          >
            Add provider
          </Button>
        </Section>
      </form>

      <Section title="Configured">
        {providers.length === 0 ? (
          <EmptyState
            compact
            title="No providers"
            reason="No providers — email/password sign-in only."
          />
        ) : (
          <ul>
            {providers.map((p) => (
              <li key={p.key} className="border-b border-lining-faint py-2">
                <Row as="div" className="h-auto min-h-9 justify-between border-b-0 px-0">
                  <div className="min-w-0">
                    <span className="text-body font-medium text-ink">{p.label}</span>
                    <span className="ml-2 font-mono text-micro uppercase tracking-wider text-ink-tertiary">
                      {p.type} · {p.key}
                    </span>
                    <span
                      className={`ml-2 rounded-sm px-1.5 py-0.5 font-mono text-micro uppercase tracking-wider ${
                        p.source === "env"
                          ? "bg-surface-2 text-ink-subtle"
                          : "bg-accent-soft text-accent"
                      }`}
                    >
                      {p.source === "env" ? "env" : "db"}
                    </span>
                  </div>
                  {p.source === "db" && p.id && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => test(p)}
                        disabled={testing === p.id}
                      >
                        {testing === p.id ? "testing…" : "test"}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>
                        edit
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(p)}>
                        delete
                      </Button>
                    </div>
                  )}
                </Row>
                {p.source === "env" && (
                  <p className="mt-1 text-xs text-ink-tertiary">
                    configured by environment — edit via env vars
                  </p>
                )}
                {p.envShadowed && (
                  <p className="mt-1 text-xs text-ink-tertiary">
                    shadowed — an env provider owns this key
                  </p>
                )}
                {testResult[p.id ?? ""] && (
                  <p className="mt-1 text-xs text-ink-muted">
                    {testResult[p.id ?? ""]}
                  </p>
                )}
                {editing?.id === p.id && (
                  <form
                    onSubmit={(e) => saveEdit(e, p)}
                    className="mt-3 border-t border-lining-faint pt-3"
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <Input name="label" label="Label" labelHidden defaultValue={p.label} />
                      <Input name="clientId" label="Client ID" labelHidden defaultValue={p.clientId} />
                    </div>
                    {p.type !== "github" && (
                      <div className="mt-3">
                        <Input
                          name="issuer"
                          label="Issuer"
                          labelHidden
                          defaultValue={p.issuer ?? ""}
                          placeholder="issuer"
                        />
                      </div>
                    )}
                    <div className="mt-3">
                      <Input
                        name="clientSecret"
                        label="Client secret"
                        labelHidden
                        type="password"
                        placeholder="client secret — leave blank to keep"
                      />
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                        cancel
                      </Button>
                      <Button type="submit" variant="primary" size="sm" disabled={pending}>
                        save
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-provider-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/70 px-6"
        >
          <div className="w-full max-w-sm rounded-md border border-lining bg-surface-1 p-5">
            <h2 id="delete-provider-title" className="text-sm font-semibold">
              Delete provider
            </h2>
            <p className="mt-2 text-sm text-ink-subtle">
              Users who only sign in via {confirmDelete.label} will lose
              access.
              {lastDbProvider &&
                " This is the only configured provider — deleting it leaves the instance password-auth only."}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
                cancel
              </Button>
              <Button
                variant="danger"
                solid
                onClick={() => remove(confirmDelete)}
                disabled={lastDbProvider}
              >
                delete
              </Button>
            </div>
            {lastDbProvider && (
              <p className="mt-2 text-xs text-ink-subtle">
                Deletion blocked — configure another sign-in method first.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
