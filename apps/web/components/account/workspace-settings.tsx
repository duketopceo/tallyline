"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { validateSlug } from "@/lib/account-forms";
import { Button, buttonClass, Input, Section } from "@tallyline/silver-lining/react";
import { errorMessage, formatDate, Notice, TypeToConfirm } from "@/components/account/ui";

export interface WorkspaceInfo {
  slug: string;
  name: string;
  deletedAt: string | null;
  purgeAfter: string | null;
}

export function WorkspaceSettings({ ws, role }: { ws: WorkspaceInfo; role: string }) {
  const router = useRouter();
  const isOwner = role === "owner";
  const canExport = role === "owner" || role === "admin";
  const canEdit = canExport && !ws.deletedAt;
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsSaved, setDetailsSaved] = useState(false);

  const closeLeave = useCallback(() => {
    setLeaving(false);
    setLeaveError(null);
  }, []);

  async function saveDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? "").trim();
    const slug = isOwner ? String(fd.get("slug") ?? "").trim() : ws.slug;
    setDetailsSaved(false);
    if (name === "") return setDetailsError("Enter a workspace name.");
    const badSlug = validateSlug(slug);
    if (badSlug) return setDetailsError(badSlug);
    setBusy(true);
    setDetailsError(null);
    const res = await fetch("/api/settings/workspace", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, ...(slug !== ws.slug ? { slug } : {}) }),
    });
    setBusy(false);
    if (res.ok) {
      setDetailsSaved(true);
      router.refresh();
    } else {
      setDetailsError(await errorMessage(res, "Could not save the workspace. Try again."));
    }
  }

  async function leaveWorkspace(typed: string) {
    setBusy(true);
    setLeaveError(null);
    const res = await fetch("/api/settings/workspace/leave", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: typed }),
    });
    if (res.ok) {
      window.location.assign("/settings/workspace");
      return;
    }
    setBusy(false);
    setLeaveError(await errorMessage(res, "Could not leave the workspace. Try again."));
  }
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  const closeDelete = useCallback(() => {
    setDeleting(false);
    setError(null);
  }, []);

  async function scheduleDeletion(typed: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/settings/workspace/deletion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: typed }),
    });
    setBusy(false);
    if (res.ok) {
      setDeleting(false);
      setRestored(false);
      router.refresh();
    } else {
      setError(await errorMessage(res, "Could not delete the workspace. Try again."));
    }
  }

  async function restore() {
    setBusy(true);
    setRestoreError(null);
    const res = await fetch("/api/settings/workspace/restore", { method: "POST" });
    setBusy(false);
    if (res.ok) {
      setRestored(true);
      router.refresh();
    } else {
      setRestoreError(await errorMessage(res, "Could not restore the workspace. Try again."));
    }
  }

  const exportLink = (
    <a href="/api/settings/workspace/export" download className={buttonClass()}>
      Download workspace export
    </a>
  );

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4">
      {ws.deletedAt && ws.purgeAfter && (
        <Notice tone="attention" title={`${ws.name} is scheduled for deletion`}>
          <p>
            It is closed for everyone and will be permanently deleted on{" "}
            <time dateTime={ws.purgeAfter} className="tabular-nums">{formatDate(ws.purgeAfter)}</time>.
            {isOwner ? " Restore it to bring everything back as it was." : " Ask an owner to restore it."}
          </p>
          {isOwner && (
            <Button variant="primary" onClick={restore} loading={busy} loadingLabel="Restoring…" className="mt-3">
              Restore workspace
            </Button>
          )}
          {restoreError && <p className="mt-2 text-urgent">{restoreError}</p>}
        </Notice>
      )}
      {restored && !ws.deletedAt && <Notice tone="healthy" title={`${ws.name} is restored`} />}

      <Section title="Workspace" className="sl-bezel-deco rounded-sm bg-surface-1 p-4">
        <dl className="mt-3 grid grid-cols-[96px_1fr] gap-y-2 text-body">
          <dt className="text-ink-subtle">Name</dt>
          <dd className="text-ink">{ws.name}</dd>
          <dt className="text-ink-subtle">Slug</dt>
          <dd className="font-mono text-ink">{ws.slug}</dd>
          <dt className="text-ink-subtle">Your role</dt>
          <dd className="text-ink">{role}</dd>
        </dl>
      </Section>

      {canEdit && (
        <Section
          title="Edit workspace"
          className="sl-bezel-deco rounded-sm bg-surface-1 p-4"
          hint={
            isOwner
              ? "Changing the slug changes every link to this workspace. Old links stop working."
              : "Admins can rename the workspace. Only an owner can change the slug."
          }
        >
          <form onSubmit={saveDetails} className="mt-1" noValidate>
            <div className="mt-3 flex flex-col gap-3">
              <Input id="ws-name" label="Name" name="name" defaultValue={ws.name} maxLength={120} />
              <Input
                id="ws-slug"
                label="Slug"
                name="slug"
                defaultValue={ws.slug}
                maxLength={48}
                readOnly={!isOwner}
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                helper={isOwner ? undefined : "Only an owner can change the slug."}
              />
            </div>
            {detailsError && (
              <div className="mt-3">
                <Notice tone="error" title={detailsError} />
              </div>
            )}
            {detailsSaved && !detailsError && (
              <div className="mt-3">
                <Notice tone="healthy" title="Workspace saved" />
              </div>
            )}
            <Button type="submit" variant="primary" loading={busy} loadingLabel="Saving…" className="mt-4">
              Save workspace
            </Button>
          </form>
        </Section>
      )}

      <Section
        title="Export"
        className="sl-bezel-deco rounded-sm bg-surface-1 p-4"
        hint="One JSON file with every issue, comment, project, cycle, view, agent, webhook and activity entry in this workspace, plus an attachments manifest. Secrets and token hashes are left out."
      >
        <div className="mt-4">
          {canExport ? exportLink : <p className="text-body text-ink-subtle">Admins and owners can export.</p>}
        </div>
      </Section>

      <Section
        title="Leave workspace"
        tone="danger"
        className="sl-bezel-deco rounded-sm bg-surface-1 p-4"
        hint={
          isOwner
            ? "You can leave once another person is an owner. You lose access to its issues and your personal access tokens for it stop working."
            : "You lose access to its issues, and your personal access tokens for it stop working. An owner or admin can invite you back."
        }
      >
        <Button variant="danger" onClick={() => setLeaving(true)} className="mt-4">
          Leave workspace
        </Button>
      </Section>

      {!ws.deletedAt && (
        <Section
          title="Danger zone"
          tone="danger"
          className="sl-bezel-deco rounded-sm bg-surface-1 p-4"
          hint={
            isOwner
              ? "Deleting closes the workspace for everyone right away. You can restore it for 7 days; after that it is permanently deleted with everything in it."
              : "Only an owner can delete this workspace."
          }
        >
          {isOwner && (
            <Button variant="danger" onClick={() => setDeleting(true)} className="mt-4">
              Delete workspace
            </Button>
          )}
        </Section>
      )}

      {leaving && (
        <TypeToConfirm
          title={`Leave ${ws.name}`}
          expected={ws.slug}
          inputLabel={`Type ${ws.slug} to confirm`}
          confirmLabel={`Leave ${ws.slug}`}
          busy={busy}
          error={leaveError}
          onConfirm={leaveWorkspace}
          onCancel={closeLeave}
        >
          <p>You lose access right away. Your issues and comments stay with the workspace.</p>
          <p>If this is your only workspace, or you are its only owner, you cannot leave yet.</p>
        </TypeToConfirm>
      )}

      {deleting && (
        <TypeToConfirm
          title={`Delete ${ws.name}`}
          expected={ws.slug}
          inputLabel={`Type ${ws.slug} to confirm`}
          confirmLabel={`Delete ${ws.slug}`}
          busy={busy}
          error={error}
          onConfirm={scheduleDeletion}
          onCancel={closeDelete}
        >
          <p>Everyone loses access right away. Agents and webhooks stop.</p>
          <p>You can restore it for 7 days. After that, it is permanently deleted and cannot be recovered.</p>
          <p>
            Want a copy first?{" "}
            <a href="/api/settings/workspace/export" download className="rounded-xs text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              Download workspace export
            </a>
          </p>
        </TypeToConfirm>
      )}
    </div>
  );
}
