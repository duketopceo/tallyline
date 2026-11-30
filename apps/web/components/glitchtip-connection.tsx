"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Notice } from "@tallyline/silver-lining/react";
import { syncStatusText } from "@/lib/glitchtip-errors";

export interface GlitchtipConnectionStatus {
  baseUrl: string;
  tokenLast4: string;
  status: string | null;
  lastCheckedAt: string | null;
}

// Connect GlitchTip once per workspace so projects can show their error feed.
// The token is sent once and never shown again; only its last four characters.
export function GlitchtipConnectionPanel({ connection }: { connection: GlitchtipConnectionStatus | null }) {
  const router = useRouter();
  const [baseUrl, setBaseUrl] = useState(connection?.baseUrl ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/glitchtip/connection", {
        method,
        headers: { "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setError(data?.error?.message ?? "That did not work. Nothing was changed.");
        return false;
      }
      return true;
    } catch {
      setError("Could not reach the server. Nothing was changed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!baseUrl.trim()) {
      setError("Enter the address of your GlitchTip server.");
      return;
    }
    if (!connection && !token.trim()) {
      setError("Enter an API token from GlitchTip.");
      return;
    }
    if (await call("PUT", { baseUrl: baseUrl.trim(), ...(token.trim() ? { token: token.trim() } : {}) })) {
      setToken("");
      router.refresh();
    }
  }

  async function disconnect() {
    if (!confirm("Disconnect GlitchTip? Projects keep their mapping but stop showing errors.")) return;
    if (await call("DELETE")) router.refresh();
  }

  return (
    <section aria-labelledby="glitchtip-feed-heading" className="border-t border-lining-faint p-4">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 id="glitchtip-feed-heading" className="text-sm font-semibold">
          GlitchTip error feed
        </h2>
        <span className="font-mono text-micro text-ink-tertiary">
          {connection ? `token …${connection.tokenLast4} · ${syncStatusText(connection.status)}` : "not connected"}
        </span>
      </div>
      <p className="mb-3 max-w-prose text-sm text-ink-subtle">
        Connect your GlitchTip server so each project can show its production errors. Then open a
        project and choose which GlitchTip project it reads. The token is stored sealed and is
        never shown again.
      </p>
      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}
      <div className="mb-3 grid max-w-xl gap-3">
        <Input
          label="GlitchTip address"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://glitchtip.example.com"
          autoComplete="off"
        />
        <Input
          label={`API token ${connection ? "(leave empty to keep the saved one)" : ""}`.trim()}
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={busy}>
          {connection ? "Save connection" : "Connect GlitchTip"}
        </Button>
        {connection && (
          <Button variant="ghost" size="sm" onClick={disconnect} disabled={busy}>
            disconnect
          </Button>
        )}
      </div>
    </section>
  );
}
