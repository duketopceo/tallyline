"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input, Section } from "@tallyline/silver-lining/react";
import { errorMessage, Notice } from "@/components/account/ui";
import { PASSWORD_MIN, validatePasswordChange, validateProfile } from "@/lib/account-forms";

// Settings > Account: edit name and picture. The email is shown by the
// account panel and changes through support, so it is not editable here.
export function ProfileForm({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const checked = validateProfile(String(fd.get("name") ?? ""), String(fd.get("avatarUrl") ?? ""));
    setSaved(false);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(checked.body),
    });
    setBusy(false);
    if (res.ok) {
      setSaved(true);
      router.refresh();
    } else {
      setError(await errorMessage(res, "Could not save your profile. Try again."));
    }
  }

  return (
    <Section title="Edit profile" hint="Your name and picture show on issues, comments and the members list." className="sl-bezel-deco rounded-sm bg-surface-1 p-4">
      <form onSubmit={submit} className="mt-1" noValidate>
        <div className="mt-3 flex flex-col gap-3">
          <Input id="profile-name" label="Name" name="name" defaultValue={name} maxLength={120} autoComplete="name" />
          <Input
            id="profile-avatar"
            label="Picture address (optional)"
            name="avatarUrl"
            type="url"
            inputMode="url"
            defaultValue={avatarUrl ?? ""}
            placeholder="https://"
            autoComplete="off"
            helper="A link to an image, starting with https://. Leave it empty to show your initials."
          />
        </div>
        {error && (
          <div className="mt-3">
            <Notice tone="error" title={error} />
          </div>
        )}
        {saved && !error && (
          <div className="mt-3">
            <Notice tone="healthy" title="Profile saved" />
          </div>
        )}
        <Button type="submit" variant="primary" loading={busy} loadingLabel="Saving…" className="mt-4">
          Save profile
        </Button>
      </form>
    </Section>
  );
}

// Settings > Account: change password while signed in. Shown only to people
// who have one; others get the way to set one.
export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!hasPassword) {
    return (
      <Section title="Password" className="sl-bezel-deco rounded-sm bg-surface-1 p-4">
        <p className="mt-2 text-body text-ink-muted">
          You sign in without a password. To add one,{" "}
          <Link href="/forgot-password" className="rounded-xs text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            request a password link
          </Link>
          .
        </p>
      </Section>
    );
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const current = String(fd.get("current") ?? "");
    const next = String(fd.get("next") ?? "");
    setDone(false);
    const invalid = validatePasswordChange(current, next, String(fd.get("confirm") ?? ""));
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/account/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPassword: next }),
    });
    setBusy(false);
    if (res.ok) {
      form.reset();
      setDone(true);
    } else {
      setError(await errorMessage(res, "Could not change your password. Try again."));
    }
  }

  return (
    <Section
      title="Change password"
      hint={`At least ${PASSWORD_MIN} characters. Your other signed-in browsers and devices are signed out; personal access tokens keep working.`}
      className="sl-bezel-deco rounded-sm bg-surface-1 p-4"
    >
      <form onSubmit={submit} className="mt-1" noValidate>
        <div className="mt-3 flex flex-col gap-3">
          <Input id="pw-current" label="Current password" name="current" type="password" autoComplete="current-password" />
          <Input id="pw-next" label="New password" name="next" type="password" autoComplete="new-password" />
          <Input id="pw-confirm" label="Confirm new password" name="confirm" type="password" autoComplete="new-password" />
        </div>
        {error && (
          <div className="mt-3">
            <Notice tone="error" title={error} />
          </div>
        )}
        {done && !error && (
          <div className="mt-3">
            <Notice tone="healthy" title="Password changed" />
          </div>
        )}
        <Button type="submit" variant="primary" loading={busy} loadingLabel="Changing…" className="mt-4">
          Change password
        </Button>
      </form>
    </Section>
  );
}
