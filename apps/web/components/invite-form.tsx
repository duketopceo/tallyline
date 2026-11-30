"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, EmptyState, Input, Notice, Row, Section, Select } from "@tallyline/silver-lining/react";
import { ConfirmDialog } from "@/components/settings/ui";

export interface InviteRow {
  id: string;
  email: string | null;
  role: "member" | "admin";
  teamId: string | null;
  expiresAt: string;
}

export interface TeamRow {
  id: string;
  key: string;
  name: string;
}

export function InvitePanel({
  invites,
  teams,
}: {
  invites: InviteRow[];
  teams: TeamRow[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<InviteRow | null>(null);
  const [copied, setCopied] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setJoinUrl(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/settings/invites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(fd.get("email") ? { email: fd.get("email") } : {}),
        role: fd.get("role"),
        ...(fd.get("teamId") ? { teamId: fd.get("teamId") } : {}),
        expiresInDays: Number(fd.get("expiresInDays") || 7),
      }),
    });
    setPending(false);
    const d = (await res.json().catch(() => null)) as {
      joinUrl?: string;
      error?: { message?: string };
    } | null;
    if (res.ok && d?.joinUrl) {
      setJoinUrl(d.joinUrl);
      (e.target as HTMLFormElement).reset();
      router.refresh();
    } else {
      setError(d?.error?.message ?? "could not create invite");
    }
  }

  async function revoke(invite: InviteRow) {
    setConfirmRevoke(null);
    const res = await fetch(`/api/settings/invites/${invite.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      router.refresh();
    } else {
      const d = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(d?.error?.message ?? "could not revoke invite");
    }
  }

  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const teamName = (id: string | null) =>
    id ? (teams.find((t) => t.id === id)?.key ?? id.slice(0, 8)) : "—";

  return (
    <div className="grid gap-6 p-4 lg:grid-cols-2">
      <form onSubmit={create}>
        <Section title="Invite link" hint="Share the join URL — bound to an email, or open to anyone holding it.">
          <div className="mt-3 flex flex-col gap-3">
            {error && <Notice tone="error" title={error} />}

            <Input
              id="inv-email"
              name="email"
              type="email"
              label="Email (optional — binds the invite to one address)"
            />

            <div className="grid grid-cols-2 gap-3">
              <Select id="inv-role" name="role" label="Role" defaultValue="member">
                <option value="member">member</option>
                <option value="admin">admin</option>
              </Select>
              <Select id="inv-team" name="teamId" label="Team (optional)">
                <option value="">—</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.key}
                  </option>
                ))}
              </Select>
            </div>

            <Input
              id="inv-days"
              name="expiresInDays"
              type="number"
              min={1}
              max={90}
              defaultValue={7}
              label="Expires in days"
              className="tabular-nums"
            />

            <Button type="submit" variant="primary" loading={pending} loadingLabel="Creating…" className="w-full">
              Create invite
            </Button>

            {joinUrl && (
              <div className="border-t border-lining-faint pt-3">
                <p className="font-mono text-micro uppercase text-ink-tertiary">join url — shown once</p>
                <p className="mt-1 break-all font-mono text-xs text-ink">{joinUrl}</p>
                <Button size="sm" onClick={() => copy(joinUrl)} className="mt-2">
                  {copied ? "copied" : "copy"}
                </Button>
              </div>
            )}
          </div>
        </Section>
      </form>

      <Section title="Pending invites" count={invites.length}>
        {invites.length === 0 ? (
          <EmptyState compact title="No open invites" reason="No open invites." />
        ) : (
          <ul className="mt-2 divide-y divide-lining-faint">
            {invites.map((i) => (
              <Row as="li" key={i.id} className="justify-between">
                <div className="min-w-0 truncate">
                  <span className="text-ink">{i.email ?? "open link"}</span>
                  <span
                    className="ml-2 font-mono text-micro uppercase tabular-nums text-ink-tertiary"
                    // date format follows the viewer's locale, which can differ from the server's
                    suppressHydrationWarning
                  >
                    {i.role} · {teamName(i.teamId)} · exp{" "}
                    {new Date(i.expiresAt).toLocaleDateString()}
                  </span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setConfirmRevoke(i)}>
                  revoke
                </Button>
              </Row>
            ))}
          </ul>
        )}
      </Section>

      {confirmRevoke && (
        <ConfirmDialog
          title="Revoke invite"
          confirmLabel="revoke"
          onConfirm={() => revoke(confirmRevoke)}
          onCancel={() => setConfirmRevoke(null)}
        >
          Revoke the invite for {confirmRevoke.email ?? "the open link"}? The join URL stops working immediately.
        </ConfirmDialog>
      )}
    </div>
  );
}
