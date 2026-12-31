"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard } from "@/components/account/auth-card";
import { Button, buttonClass, Input } from "@tallyline/silver-lining/react";
import { errorMessage, Notice } from "@/components/account/ui";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <ResetInner />
    </Suspense>
  );
}

function ResetInner() {
  const token = useSearchParams().get("token") ?? "";
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    if (password !== String(fd.get("confirm") ?? "")) {
      setError("The two passwords do not match. Type the same password in both fields.");
      return;
    }
    setPending(true);
    setError(null);
    const res = await fetch("/api/auth/password/reset", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    setPending(false);
    if (res.ok) setDone(true);
    else setError(await errorMessage(res, "Could not set the password. Request a new link."));
  }

  if (!token) {
    return (
      <AuthCard
        title="Set a new password"
        description="At least 10 characters. Setting it signs you out on every device; personal access tokens keep working."
      >
        <div className="mt-5">
          <Notice tone="error" title="This link is missing its token">
            Open the link from the email again, or{" "}
            <Link href="/forgot-password" className="text-accent rounded-xs underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              request a new one
            </Link>
            .
          </Notice>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
        title="Set a new password"
        description="At least 10 characters. Setting it signs you out on every device; personal access tokens keep working."
      >
      {done ? (
        <div className="mt-5">
          <Notice tone="healthy" title="Password changed">
            You were signed out everywhere. Sign in with your new password.
          </Notice>
          <Link href="/login" className={`${buttonClass({ variant: "primary" })} mt-5 w-full`}>
            Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit}>
          {error && (
            <div className="mt-4">
              <Notice tone="error" title={error}>
                {/expired|used/.test(error) && (
                  <Link href="/forgot-password" className="text-accent rounded-xs underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                    Request a new link
                  </Link>
                )}
              </Notice>
            </div>
          )}
          <div className="mt-4 flex flex-col gap-4">
            <Input
              label="New password"
              id="password"
              name="password"
              type="password"
              required
              minLength={10}
              autoFocus
              autoComplete="new-password"
            />
            <Input
              label="Type it again"
              id="confirm"
              name="confirm"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
            />
            <Button type="submit" variant="primary" loading={pending} loadingLabel="Saving…" className="mt-2 w-full">
              Set new password
            </Button>
          </div>
        </form>
      )}
    </AuthCard>
  );
}
