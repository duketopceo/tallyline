"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, ButtonLink, Input, Notice } from "@tallyline/silver-lining/react";

// NEXT_PUBLIC_* inlines into the client bundle — the browser-reachable
// API origin (lib/api.ts is server-only and can't be imported here)
const PUBLIC_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// pending-link challenge — the OAuth identity matched an existing account
// by email; prove control of that account (password when it has one, else
// the live session) to write the auth_identities row
export default function LinkPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center px-6" />}>
      <LinkInner />
    </Suspense>
  );
}

function LinkInner() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code") ?? "";
  const provider = params.get("provider") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [linked, setLinked] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || !code) return;
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, password: fd.get("password") || undefined }),
    });
    setPending(false);
    const d = (await res.json().catch(() => null)) as
      | { error?: { message?: string }; providerKey?: string }
      | null;
    if (res.ok) {
      setLinked(true);
    } else {
      setError(d?.error?.message ?? "could not link this account");
    }
  }

  if (linked) {
    // account linked — send the user back through provider start so the
    // now-resolving identity completes the normal login path
    const start = `${PUBLIC_API_URL}/v1/auth/oauth/${provider}/start`;
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-sm rounded-md border border-lining bg-surface-1 p-6">
          <h1 className="text-headline font-semibold">Account linked</h1>
          <p className="mt-2 text-sm text-ink-subtle">
            Your sign-in provider is connected — continue to finish signing in.
          </p>
          <ButtonLink href={start} variant="primary" className="mt-5 w-full">
            Continue
          </ButtonLink>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-md border border-lining bg-surface-1 p-6"
      >
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          tallyline
        </p>
        <h1 className="mt-2 text-headline font-semibold">Link your account</h1>
        <p className="mt-2 text-sm text-ink-subtle">
          An account already exists with this email — verify it's you to
          connect the sign-in provider.
        </p>

        <div className="mt-5 flex flex-col gap-4">
          {error && <Notice tone="error" title={error} />}
          <Input label="Account password" id="password" name="password" type="password" autoFocus />
          <Button type="submit" variant="primary" disabled={!code} loading={pending} loadingLabel="Verifying…" className="w-full">
            Link account
          </Button>
          <Button variant="ghost" onClick={() => router.replace("/login")} className="w-full">
            back to sign in
          </Button>
        </div>
      </form>
    </main>
  );
}
