"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Input, Notice } from "@tallyline/silver-lining/react";
import { TallyMark } from "@/components/tally-mark";
import { DEFAULT_LANDING } from "@/lib/landing";

export default function BootstrapPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center px-6" />}>
      <BootstrapInner />
    </Suspense>
  );
}

function BootstrapInner() {
  const router = useRouter();
  const params = useSearchParams();
  // OAuth first-login: the exchange is held pending until this form
  // supplies workspace/team names — email+password already came from
  // the provider identity, so only the org fields render
  const oauthCode = params.get("code");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onOauthSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/callback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: oauthCode,
        bootstrap: {
          workspaceSlug: fd.get("workspaceSlug"),
          workspaceName: fd.get("workspaceName"),
          teamKey: fd.get("teamKey") || "DOK",
        },
      }),
    });
    setPending(false);
    if (res.ok) {
      const d = (await res.json()) as { returnTo?: string };
      router.replace(d.returnTo ?? DEFAULT_LANDING);
      router.refresh();
    } else {
      const data = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(data?.error?.message ?? "could not finish setup — try again");
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/bootstrap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workspaceSlug: fd.get("workspaceSlug"),
        workspaceName: fd.get("workspaceName"),
        teamKey: fd.get("teamKey") || "DOK",
        email: fd.get("email"),
        name: fd.get("name"),
        password: fd.get("password"),
      }),
    });
    setPending(false);
    if (res.ok) {
      router.replace(DEFAULT_LANDING);
      router.refresh();
    } else {
      const data = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(data?.error?.message ?? "bootstrap failed — check the fields");
    }
  }

  const orgFields = (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Workspace name" id="workspaceName" name="workspaceName" required />
        <Input label="Slug" id="workspaceSlug" name="workspaceSlug" required pattern="[a-z0-9-]+" />
      </div>
      <Input
        label="Team key (issue prefix, e.g. DOK)"
        id="teamKey"
        name="teamKey"
        pattern="[A-Z][A-Z0-9]*"
        maxLength={6}
        placeholder="DOK"
      />
    </>
  );

  const errorNotice = error && <Notice tone="error" title={error} />;

  if (oauthCode) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <form
          onSubmit={onOauthSubmit}
          className="w-full max-w-md rounded-md border border-lining bg-surface-1 p-6"
        >
          <div className="flex items-center gap-2">
            <TallyMark size={24} />
            <span className="text-title font-semibold tracking-tight">tallyline</span>
          </div>
          <h1 className="mt-2 text-headline font-semibold">Name your workspace</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            You're the first user — finish setup by naming the workspace and
            its issue prefix.
          </p>
          <div className="mt-4 flex flex-col gap-4">
            {errorNotice}
            {orgFields}
            <Button type="submit" variant="primary" loading={pending} loadingLabel="Creating…" className="mt-2 w-full">
              Create workspace
            </Button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-md border border-lining bg-surface-1 p-6"
      >
        <div className="flex items-center gap-2">
          <TallyMark size={24} />
          <span className="text-title font-semibold tracking-tight">tallyline</span>
        </div>
        <h1 className="mt-2 text-headline font-semibold">First-run setup</h1>
        <p className="mt-1 text-sm text-ink-subtle">
          Create the workspace, its first team, and the owner account. This
          screen locks after the first run.
        </p>
        <div className="mt-4 flex flex-col gap-4">
          {errorNotice}
          {orgFields}
          <div className="grid grid-cols-2 gap-3">
            <Input label="Your name" id="name" name="name" required />
            <Input label="Email" id="email" name="email" type="email" required />
          </div>
          <Input label="Password (10+ chars)" id="password" name="password" type="password" required minLength={10} />
          <Button type="submit" variant="primary" loading={pending} loadingLabel="Creating…" className="mt-2 w-full">
            Create workspace
          </Button>
        </div>
      </form>
    </main>
  );
}
