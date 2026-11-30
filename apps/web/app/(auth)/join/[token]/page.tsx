"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Button, ButtonLink, Input, Notice, Skeleton } from "@tallyline/silver-lining/react";
import { DEFAULT_LANDING } from "@/lib/landing";

// invite landing — authed users accept in place; unauthed users either log
// in (return_to round-trips this page) or claim with {name, password} on
// password-enabled installs; OAuth-configured installs round-trip through
// provider start with the invite carried in state
export default function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();
  const [state, setState] = useState<
    | "loading"
    | "authed"
    | "claim"
    | "oauth"
    | "done"
    | "gone"
  >("loading");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [providers, setProviders] = useState<{ key: string; label: string; startUrl: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetch("/api/me");
      if (cancelled) return;
      if (me.ok) {
        setState("authed");
        return;
      }
      const methods = await fetch("/api/auth/methods").then((r) =>
        r.ok ? r.json() : null,
      );
      if (cancelled) return;
      setProviders(methods?.providers ?? []);
      setState(methods?.password === false ? "oauth" : "claim");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function accept() {
    setPending(true);
    setError(null);
    const res = await fetch("/api/auth/accept-invite", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    setPending(false);
    if (res.ok) {
      setState("done");
      router.replace(DEFAULT_LANDING);
      router.refresh();
    } else if (res.status === 410) {
      setState("gone");
    } else {
      const d = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(d?.error?.message ?? "could not accept this invite");
    }
  }

  async function claim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/accept-invite", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token,
        name: fd.get("name"),
        password: fd.get("password"),
      }),
    });
    setPending(false);
    if (res.ok) {
      router.replace(DEFAULT_LANDING);
      router.refresh();
    } else if (res.status === 410) {
      setState("gone");
    } else {
      const d = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(d?.error?.message ?? "could not claim this invite");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm rounded-md border border-lining bg-surface-1 p-6">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          tallyline
        </p>
        <h1 className="mt-2 text-headline font-semibold">Join the workspace</h1>

        {error && (
          <div className="mt-4">
            <Notice tone="error" title={error} />
          </div>
        )}

        {state === "loading" && (
          <div role="status" aria-busy="true" aria-label="Checking your invite" className="mt-4 space-y-2">
            <Skeleton width="70%" />
            <Skeleton width="45%" />
            <span className="sr-only">checking your invite…</span>
          </div>
        )}
        {state === "gone" && (
          <p className="mt-4 text-sm text-ink-muted">
            This invite has expired or already been used — ask an admin for a
            new link.
          </p>
        )}
        {state === "authed" && (
          <>
            <p className="mt-2 text-sm text-ink-subtle">
              You're signed in — accept the invite to join.
            </p>
            <Button variant="primary" onClick={accept} loading={pending} loadingLabel="Joining…" className="mt-5 w-full">
              Accept invite
            </Button>
          </>
        )}
        {state === "claim" && (
          <>
            <p className="mt-2 text-sm text-ink-subtle">
              Create your account to accept the invite. Already have one?{" "}
              <Link
                className="rounded-xs text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                href={`/login?return_to=${encodeURIComponent(`/join/${token}`)}`}
              >
                Sign in
              </Link>
            </p>
            {providers.map((p) => (
              <ButtonLink key={p.key} href={`${p.startUrl}&invite=${encodeURIComponent(token)}`} className="mt-3 w-full">
                Continue with {p.label}
              </ButtonLink>
            ))}
            <form onSubmit={claim} className="mt-3 flex flex-col gap-4">
              <Input label="Name" id="name" name="name" required autoFocus />
              <Input label="Password" id="password" name="password" type="password" required minLength={10} />
              <Button type="submit" variant="primary" loading={pending} loadingLabel="Joining…" className="mt-1 w-full">
                Create account &amp; join
              </Button>
            </form>
          </>
        )}
        {state === "oauth" && (
          <>
            <p className="mt-2 text-sm text-ink-subtle">
              Accept the invite with your sign-in provider.
            </p>
            {providers.map((p) => (
              <ButtonLink key={p.key} href={`${p.startUrl}&invite=${encodeURIComponent(token)}`} className="mt-3 w-full">
                Continue with {p.label}
              </ButtonLink>
            ))}
            <p className="mt-4 text-xs text-ink-subtle">
              Already have an account?{" "}
              <Link
                className="rounded-xs text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                href={`/login?return_to=${encodeURIComponent(`/join/${token}`)}`}
              >
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
