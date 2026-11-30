"use client";

import { useState } from "react";
import { Button, Notice, Select } from "@tallyline/silver-lining/react";
import { isNavigableRedirect } from "@/lib/consent-redirect";

export interface ConsentView {
  requestId: string;
  csrf: string;
  client: { id: string; name: string; kind: "dcr" | "cimd" };
  redirectUri: string;
  redirectHost: string;
  loopbackOnly: boolean;
  scopes: ("read" | "write")[];
  workspaces: { slug: string; name: string; role: string }[];
  emailVerified?: boolean;
  unavailableReason?: string | null;
}

// only web URLs and private-use app schemes are ever navigated to (see
// lib/consent-redirect.ts); the API already pinned this to the client's
// registered redirect URI
function safeNavigate(url: string): boolean {
  if (!isNavigableRedirect(url)) return false;
  window.location.assign(url);
  return true;
}

export function ConsentForm({ view }: { view: ConsentView }) {
  const canWrite = view.scopes.includes("write");
  const [workspace, setWorkspace] = useState(view.workspaces[0]?.slug ?? "");
  const [access, setAccess] = useState<"read" | "write">(canWrite ? "write" : "read");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // the API refuses approval until the email is confirmed; say why up front
  const blockedReason =
    view.emailVerified === false
      ? (view.unavailableReason ?? "Confirm your email before connecting an app.")
      : null;

  async function decide(approve: boolean) {
    setPending(true);
    setError(null);
    const res = await fetch(`/api/oauth/consent/${encodeURIComponent(view.requestId)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        approve,
        csrf: view.csrf,
        ...(approve
          ? { workspace, scopes: access === "write" ? ["read", "write"] : ["read"] }
          : {}),
      }),
    });
    const data = (await res.json().catch(() => null)) as
      | { redirectTo?: string; error?: { message?: string } }
      | null;
    if (res.ok && data?.redirectTo && safeNavigate(data.redirectTo)) return;
    setPending(false);
    setError(data?.error?.message ?? "could not complete this request");
  }

  if (view.workspaces.length === 0) {
    return (
      <>
        <h1 className="mt-2 text-headline font-semibold">No workspace to connect</h1>
        <p className="mt-2 text-sm text-ink-subtle">
          Your account is not a member of any workspace.
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="mt-2 text-headline font-semibold">
        Connect {view.client.name} to Tallyline
      </h1>
      <p className="mt-2 text-sm text-ink-subtle">
        This app will act in the workspace you choose, as an agent connected by
        you. It returns to <strong className="text-ink">{view.redirectHost}</strong>.
      </p>
      {view.loopbackOnly && (
        <div className="mt-3">
          <Notice tone="attention" title="This app runs on your own computer.">
            Only continue if you started this connection yourself.
          </Notice>
        </div>
      )}
      <div className="mt-4">
        <Select label="Workspace" id="ws" value={workspace} onChange={(e) => setWorkspace(e.target.value)}>
          {view.workspaces.map((w) => (
            <option key={w.slug} value={w.slug}>
              {w.name}
            </option>
          ))}
        </Select>
      </div>
      <fieldset className="mt-4">
        <legend className="text-body font-medium">Access</legend>
        <label className="mt-1 flex items-start gap-2 text-body">
          <input
            type="radio"
            data-sl-control="radio"
            className="mt-0.5 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            name="access"
            checked={access === "read"}
            onChange={() => setAccess("read")}
          />
          <span>Read only: view issues, agents, members and activity</span>
        </label>
        {canWrite && (
          <label className="mt-1 flex items-start gap-2 text-body">
            <input
              type="radio"
              data-sl-control="radio"
              className="mt-0.5 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              name="access"
              checked={access === "write"}
              onChange={() => setAccess("write")}
            />
            <span>Read and write: also create, update, triage and comment</span>
          </label>
        )}
      </fieldset>
      {blockedReason && (
        <div className="mt-3">
          <Notice tone="attention" title={blockedReason} />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="error" title={error} />
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <Button
          variant="primary"
          disabled={pending || !workspace || blockedReason !== null}
          onClick={() => void decide(true)}
          className="flex-1"
        >
          Allow
        </Button>
        <Button disabled={pending} onClick={() => void decide(false)} className="flex-1">
          Deny
        </Button>
      </div>
      <p className="mt-3 text-xs text-ink-subtle">
        You can revoke this connection at any time in Settings, Agents and keys.
      </p>
    </>
  );
}
