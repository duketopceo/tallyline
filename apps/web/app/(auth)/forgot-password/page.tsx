"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/account/auth-card";
import { Button, Input } from "@tallyline/silver-lining/react";
import { errorMessage, Notice } from "@/components/account/ui";

export default function ForgotPasswordPage() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    const res = await fetch("/api/auth/password/forgot", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setPending(false);
    if (res.status === 202) setSent(email);
    else setError(await errorMessage(res, "Could not send the reset link. Try again in a minute."));
  }

  return (
    <AuthCard title="Reset your password">
      {sent ? (
        <div className="mt-5">
          <Notice tone="healthy" title="Check your email">
            If an account uses {sent}, a reset link is on its way. It works once and expires in 30 minutes.
          </Notice>
          <Link href="/login" className="mt-5 inline-block rounded-xs text-body text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit}>
          <p className="mt-2 text-body text-ink-muted">
            Enter the email you sign in with. We will send a link to set a new password.
          </p>
          {error && (
            <div className="mt-4">
              <Notice tone="error" title={error} />
            </div>
          )}
          <div className="mt-4">
            <Input label="Email" id="email" name="email" type="email" required autoFocus autoComplete="email" />
          </div>
          <Button type="submit" variant="primary" loading={pending} loadingLabel="Sending…" className="mt-6 w-full">
            Send reset link
          </Button>
          <Link href="/login" className="mt-4 inline-block rounded-xs text-body text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Back to sign in
          </Link>
        </form>
      )}
    </AuthCard>
  );
}
