"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button, ButtonLink, Input, Notice } from "@tallyline/silver-lining/react";
import { LegalLinks } from "@/components/legal-links";
import { TallyMark } from "@/components/tally-mark";
import { DEFAULT_LANDING } from "@/lib/landing";

interface Provider {
  key: string;
  type: string;
  label: string;
  startUrl: string;
}

const ERROR_COPY: Record<string, string> = {
  state: "sign-in session expired — try again",
  denied: "sign-in was cancelled at the provider",
  exchange: "sign-in code expired — try again",
  invite_required: "this workspace requires an invite",
  link_disabled: "account linking is disabled on this instance",
  no_workspace: "your account has no workspace — ask an admin for an invite",
  plan_limit: "this workspace has no free member seats on its plan — ask an admin to free a seat or move to the Team plan",
  auth: "sign-in failed — try again",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas text-ink" />}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [methods, setMethods] = useState<{
    password: boolean;
    providers: Provider[];
    unavailable: boolean;
  } | null>(null);

  const returnTo = params.get("return_to") ?? params.get("next") ?? DEFAULT_LANDING;

  useEffect(() => {
    const code = params.get("error");
    if (code === "account_deleted") setNotice("Your account was deleted.");
    else if (code) setError(ERROR_COPY[code] ?? ERROR_COPY.auth!);
    fetch("/api/auth/methods")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        // on failure render the password form optimistically — the wrong
        // default is a login card with no way in
        if (!d) {
          setMethods({ password: true, providers: [], unavailable: true });
        } else {
          setMethods({ password: d.password !== false, providers: d.providers ?? [], unavailable: false });
        }
      })
      .catch(() => setMethods({ password: true, providers: [], unavailable: true }));
  }, [params]);

  function providerUrl(p: Provider) {
    const u = new URL(p.startUrl);
    if (returnTo) u.searchParams.set("return_to", returnTo);
    return u.toString();
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: fd.get("email"),
        password: fd.get("password"),
        return_to: returnTo,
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
      setError(data?.error?.message ?? "sign-in failed — check credentials");
    }
  }

  const apple = methods?.providers.find((p) => p.type === "apple") ?? null;
  const otherProviders = methods?.providers.filter((p) => p.type !== "apple") ?? [];
  return (
    <div className="grid min-h-screen bg-canvas text-ink lg:grid-cols-[minmax(420px,520px)_1fr]">
      <main className="relative flex flex-col justify-center overflow-hidden px-6 py-10 sm:px-12">
        <div aria-hidden className="sl-ambient-bloom pointer-events-none absolute inset-0" />
        <div className="relative mx-auto w-full max-w-sm">
          <Link href="/" className="flex items-center gap-2" aria-label="Tallyline home">
            <TallyMark size={28} />
            <span className="font-display text-headline font-semibold">tallyline</span>
          </Link>
          <div aria-hidden className="mt-8 h-1.5 w-24 border-x-4 border-b-2 border-accent" />
          <h1 className="mt-4 flex h-8 items-center font-display text-2xl font-semibold leading-none">Sign in</h1>
          <p className="mt-1 text-body text-ink-muted">One board for you and your agents.</p>

          {notice && (
            <p role="status" className="mt-5 rounded-sm border border-lining-bright bg-surface-2 px-3 py-2 text-body text-ink">
              {notice}
            </p>
          )}

          {error && (
            <div className="mt-5">
              <Notice tone="error" title="Could not sign in.">
                {error}
              </Notice>
            </div>
          )}

          {apple && (
            // Apple's mark guidance: black or white button, the Apple glyph, "Sign in with Apple".
            // ink on surface inverts with the theme, so it is the screen's one accent.
            <a
              href={providerUrl(apple)}
              className="mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-ink text-sm font-medium text-surface-1 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M16.37 1.43c0 1.14-.42 2.2-1.12 3-.76.88-2 1.56-3.02 1.48-.13-1.1.4-2.25 1.07-2.98.76-.84 2.05-1.46 3.07-1.5zM20.5 17.3c-.55 1.27-.82 1.84-1.53 2.96-1 1.56-2.4 3.5-4.14 3.52-1.55.02-1.95-1-4.05-.99-2.1.01-2.54 1.01-4.09.99-1.74-.02-3.07-1.77-4.07-3.33C-.19 16.1-.48 10.9 1.24 8.27c1.22-1.87 3.15-2.97 4.96-2.97 1.84 0 3 1.01 4.52 1.01 1.48 0 2.38-1.01 4.51-1.01 1.61 0 3.32.88 4.54 2.4-3.99 2.19-3.34 7.9.73 9.6z" />
              </svg>
              Sign in with Apple
            </a>
          )}

          {(!methods || methods.password) && (
            <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
              <Input label="Email" id="email" name="email" type="email" required autoFocus autoComplete="email" />
              <Input label="Password" id="password" name="password" type="password" required autoComplete="current-password" />
              <Link href="/forgot-password" className="inline-block self-start rounded-xs text-body text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                Forgot your password?
              </Link>
              <Button type="submit" variant={apple ? "secondary" : "primary"} loading={pending} loadingLabel="Signing in" className="mt-2 h-10 w-full">
                Sign in
              </Button>
            </form>
          )}

          {otherProviders.length > 0 && (
            <div className="mt-6 border-t border-lining pt-5">
              <p className="text-xs text-ink-subtle">Or continue with</p>
              <div className="mt-3 space-y-2">
                {otherProviders.map((p) => (
                  <ButtonLink key={p.key} href={providerUrl(p)} className="h-10 w-full">
                    {p.label}
                  </ButtonLink>
                ))}
              </div>
            </div>
          )}

          {methods?.unavailable && <p className="mt-4 text-xs text-ink-subtle">Sign-in providers are unavailable. Use email and password.</p>}

          <p className="mt-8 text-xs leading-relaxed text-ink-subtle">
            Hosted workspaces are private and invite-gated. Invited? Open the invite link you were sent. Running a new instance?{" "}
            <Link href="/bootstrap" className="text-accent underline underline-offset-2 hover:text-accent-hover">
              Create the first workspace
            </Link>
            , or{" "}
            <Link href="/#self-host" className="text-accent underline underline-offset-2 hover:text-accent-hover">
              self-host free in 10 minutes
            </Link>
            .
          </p>
          <p className="mt-2 text-xs text-ink-subtle">Hosted beta: no SLA, and data may be lost.</p>
          <LegalLinks className="mt-6 text-xs text-ink-subtle" />
        </div>
      </main>
      <aside aria-hidden className="relative hidden overflow-hidden border-l border-lining-faint bg-surface-1 lg:block">
        <div className="sl-ambient-bloom pointer-events-none absolute inset-0" />
        <div className="relative flex h-full items-center">
          <div className="w-full pl-12 pr-10">
            <p className="max-w-md font-display text-headline font-semibold">Agents are teammates here: identities, sessions and a review queue.</p>
            <div className="sl-glass-overlay sl-bezel-deco mt-6 overflow-hidden rounded-md p-2">
              <picture>
                <source media="(prefers-color-scheme: light)" srcSet="/landing/review-light.webp" />
                <img src="/landing/review-dark.webp" alt="" width={1280} height={800} decoding="async" className="block h-auto w-full rounded-sm" />
              </picture>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
