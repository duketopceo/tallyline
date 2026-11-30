"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, EmptyState, Notice, Select, Table, type Column } from "@tallyline/silver-lining/react";
import { ConfirmDialog } from "@/components/settings/ui";

export interface MemberRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
  createdAt: string;
}

const ROLE_ORDER = ["owner", "admin", "member"] as const;

export function MemberList({
  members,
  canAdmin,
  selfId,
}: {
  members: MemberRow[];
  canAdmin: boolean;
  selfId?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<MemberRow | null>(null);

  async function call(
    member: MemberRow,
    init: RequestInit,
    fallback: string,
  ) {
    setBusy(member.id);
    setError(null);
    const res = await fetch(`/api/settings/members/${member.id}`, init);
    setBusy(null);
    if (res.ok) {
      router.refresh();
    } else {
      const d = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(d?.error?.message ?? fallback);
    }
  }

  async function changeRole(member: MemberRow, role: string) {
    await call(
      member,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role }),
      },
      "could not change role",
    );
  }

  async function remove(member: MemberRow) {
    setConfirmRemove(null);
    await call(member, { method: "DELETE" }, "could not remove member");
  }

  const columns: Column<MemberRow>[] = [
    {
      key: "name",
      header: "Name",
      width: "30%",
      cell: (m) => (
        <span className="text-ink">
          {m.name}
          {m.userId === selfId && <span className="ml-2 font-mono text-micro text-ink-tertiary">you</span>}
        </span>
      ),
      title: (m) => m.name,
    },
    { key: "email", header: "Email", width: "36%", cell: (m) => m.email },
    {
      key: "role",
      header: "Role",
      width: "18%",
      cell: (m) =>
        canAdmin ? (
          <Select
            label={`Role for ${m.name}`}
            labelHidden
            size="sm"
            value={m.role}
            disabled={busy === m.id}
            onChange={(e) => changeRole(m, e.target.value)}
          >
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        ) : (
          <span className="font-mono text-xs uppercase text-ink-subtle">{m.role}</span>
        ),
      title: (m) => m.role,
    },
    ...(canAdmin
      ? [
          {
            key: "actions",
            header: "",
            width: "16%",
            cell: (m: MemberRow) => (
              <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(m)} disabled={busy === m.id}>
                remove
              </Button>
            ),
            title: () => "",
          },
        ]
      : []),
  ];

  return (
    <div className="p-4">
      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}
      {members.length === 0 ? (
        <EmptyState title="No members" reason="This workspace has no members yet. Invite people from the Invites page." />
      ) : (
        <Table label="Members" columns={columns} rows={members} rowKey={(m) => m.id} />
      )}

      {confirmRemove && (
        <ConfirmDialog
          title="Remove member"
          confirmLabel="remove"
          onConfirm={() => remove(confirmRemove)}
          onCancel={() => setConfirmRemove(null)}
        >
          Remove {confirmRemove.name} ({confirmRemove.email}) from this workspace? Their sessions and tokens stop working immediately.
        </ConfirmDialog>
      )}
    </div>
  );
}
