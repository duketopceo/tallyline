"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Input, Notice, Select } from "@tallyline/silver-lining/react";
import { parseUserCode, type ApprovableWorkspace } from "@/lib/device-code";

interface Pending {
  clientName: string;
  requestIp: string | null;
  requestedAt: string;
  expiresAt: string;
}

type Step =
  | { kind: "enter" }
  | { kind: "review"; code: string; pending: Pending }
  | { kind: "done"; decision: "approve" | "deny"; workspace: string };

async function errorOf(res: Response, fallback: string): Promise<string> {
  const d = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  return d?.error?.message ?? fallback;
}

export function DeviceForm({
  initialCode,
  workspaces,
  emailVerified,
}: {
  initialCode: string;
  workspaces: ApprovableWorkspace[];
  emailVerified: boolean;
}) {
  const [input, setInput] = useState(initialCode);
  const [step, setStep] = useState<Step>({ kind: "enter" });
  const [workspace, setWorkspace] = useState(workspaces[0]?.slug ?? "");
  const [access, setAccess] = useState<"read" | "write">("write");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoLooked = useRef(false);

  const first = workspaces[0]?.slug;

  async function lookup(raw: string) {
    if (pending) return;
    const code = parseUserCode(raw);
    if (!code) {
      setError("That doesn't look like a code. It has eight letters and numbers, like BCDF-GHJK.");
      return;
    }
    if (!first) return;
    setPending(true);
    setError(null);
    const res = await fetch(`/api/device/${encodeURIComponent(first)}/${encodeURIComponent(code)}`, {
      cache: "no-store",
    });
    setPending(false);
    if (res.ok) {
      setStep({ kind: "review", code, pending: (await res.json()) as Pending });
    } else if (res.status === 404) {
      setError("That code isn't valid or has expired. Run tallyline connect again for a fresh one.");
    } else {
      setError(await errorOf(res, "Could not check that code. Try again."));
    }
  }

  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;

  // arriving from the CLI with the code already in the address: check it straight away
  useEffect(() => {
    if (initialCode && first && !autoLooked.current) {
      autoLooked.current = true;
      void lookupRef.current(initialCode);
    }
  }, [initialCode, first]);

  async function decide(approve: boolean) {
    if (step.kind !== "review") return;
    setPending(true);
    setError(null);
    const res = await fetch(`/api/device/${encodeURIComponent(workspace)}/${encodeURIComponent(step.code)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        decision: approve ? "approve" : "deny",
        ...(approve ? { scopes: access === "write" ? ["read", "write"] : ["read"] } : {}),
      }),
    });
    setPending(false);
    if (res.ok) {
      setStep({ kind: "done", decision: approve ? "approve" : "deny", workspace });
      return;
    }
    setError(
      res.status === 404
        ? "That code expired or was already used. Run tallyline connect again for a fresh one."
        : await errorOf(res, "Could not complete this request."),
    );
  }

  if (workspaces.length === 0) {
    return (
      <>
        <h1 className="mt-2 text-headline font-semibold">Ask an admin to connect the CLI</h1>
        <p className="mt-2 text-sm text-ink-subtle">
          Connecting the command line needs an admin or owner of a workspace, because it creates a
          personal access token. Ask one to approve this, or create a token yourself if you are
          allowed to in Settings.
        </p>
      </>
    );
  }

  if (step.kind === "done") {
    const ws = workspaces.find((w) => w.slug === step.workspace)?.name ?? step.workspace;
    return (
      <>
        <h1 className="mt-2 text-headline font-semibold">
          {step.decision === "approve" ? "You're connected" : "Request denied"}
        </h1>
        <p className="mt-2 text-sm text-ink-subtle" role="status">
          {step.decision === "approve"
            ? `The command line is now signed in to ${ws}. You can close this tab and go back to your terminal.`
            : "Nothing was connected. You can close this tab."}
        </p>
      </>
    );
  }

  const blockedReason = !emailVerified ? "Confirm your email before connecting the command line." : null;

  if (step.kind === "enter") {
    return (
      <>
        <h1 className="mt-2 text-headline font-semibold">Connect the command line</h1>
        <p className="mt-2 text-sm text-ink-subtle">
          Enter the code your terminal is showing.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pending || input.trim() === "") return;
            void lookup(input);
          }}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Input
              label="Code"
              id="code"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="BCDF-GHJK"
              className="font-mono tracking-widest"
            />
            {error && <Notice tone="error" title={error} />}
            <Button type="submit" variant="primary" disabled={pending || input.trim() === ""} className="w-full">
              Continue
            </Button>
          </div>
        </form>
      </>
    );
  }

  return (
    <>
      <h1 className="mt-2 text-headline font-semibold">Connect {step.pending.clientName}?</h1>
      <p className="mt-2 text-sm text-ink-subtle">
        This will sign the command line in to Tallyline as you. Only continue if you just started
        this from your own terminal and the code there is{" "}
        <strong className="font-mono text-ink">{step.code}</strong>.
      </p>
      {step.pending.requestIp && (
        <p className="mt-2 text-xs text-ink-subtle">
          Requested from {step.pending.requestIp}. The code expires at{" "}
          <span className="tabular-nums">{new Date(step.pending.expiresAt).toLocaleTimeString()}</span>.
        </p>
      )}
      {workspaces.length > 1 && (
        <div className="mt-4">
          <Select label="Workspace" id="ws" value={workspace} onChange={(e) => setWorkspace(e.target.value)}>
            {workspaces.map((w) => (
              <option key={w.slug} value={w.slug}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      <fieldset className="mt-4">
        <legend className="text-body font-medium">Access</legend>
        <label className="mt-1 flex items-start gap-2 text-body">
          <input type="radio" data-sl-control="radio" className="mt-0.5 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" name="access" checked={access === "read"} onChange={() => setAccess("read")} />
          <span>Read only: view issues, agents, members and activity</span>
        </label>
        <label className="mt-1 flex items-start gap-2 text-body">
          <input type="radio" data-sl-control="radio" className="mt-0.5 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" name="access" checked={access === "write"} onChange={() => setAccess("write")} />
          <span>Read and write: also create, update, triage and comment</span>
        </label>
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
        The token lasts 90 days. You can revoke it any time in Settings, Tokens.
      </p>
    </>
  );
}
