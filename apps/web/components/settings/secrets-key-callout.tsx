import { SECRETS_KEY_CALLOUT } from "@/lib/secrets-key";

/**
 * Settings → AI and Settings → Providers: a 503 SECRETS_KEY_MISSING is an
 * operator instruction, never a generic failure toast.
 */
export function SecretsKeyCallout() {
  return (
    <div role="alert" className="rounded-sm border-x-4 border-y-2 border-attention bg-surface-1 p-4">
      <p className="flex items-center gap-2 font-display text-body font-semibold text-attention">
        <span aria-hidden="true" className="font-mono">!</span>
        {SECRETS_KEY_CALLOUT.title}
      </p>
      <div className="mt-2 text-body text-ink-muted">
        <p>{SECRETS_KEY_CALLOUT.body}</p>
      </div>
    </div>
  );
}
