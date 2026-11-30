import { EmptyState } from "@tallyline/silver-lining/react";
import { SettingsHeader } from "@/components/settings/settings-header";
import { api } from "@/lib/api";

interface Message {
  id: string;
  to: string;
  from: string;
  subject: string;
  text: string;
  kind: string;
  sentAt: string;
}

// Captured mail from the log transport (dev only). Links are rendered as
// plain text so the reader copies them deliberately.
export default async function DevInboxPage() {
  const res = await api<{ messages: Message[] }>("/v1/dev/mail");
  const messages = res.data?.messages ?? [];
  return (
    // focusable so keyboard users can scroll long mail now that the header
    // holds no links at desktop width (axe scrollable-region-focusable)
    <main tabIndex={0} aria-label="Dev inbox" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <SettingsHeader title="Dev inbox" />
      <div className="mx-auto w-full max-w-3xl space-y-3 p-4">
        {!res.ok ? (
          <EmptyState
            compact
            flavor="permission"
            title="Dev inbox unavailable"
            reason={
              res.status === 404
                ? "The dev inbox is off: it only exists with MAIL_TRANSPORT=log outside production."
                : "Only instance admins can read the dev inbox."
            }
          />
        ) : messages.length === 0 ? (
          <EmptyState
            compact
            title="No mail"
            reason="No mail yet. Password reset and email confirmation messages appear here while MAIL_TRANSPORT=log."
          />
        ) : (
          <ul aria-label="Captured mail">
            {messages.map((m) => (
              <li key={m.id} className="border-b border-lining-faint py-3">
                <p className="text-body font-medium text-ink">{m.subject}</p>
                <p className="mt-1 font-mono text-micro text-ink-subtle">
                  to {m.to} · {m.kind} · <time dateTime={m.sentAt}>{m.sentAt}</time>
                </p>
                <pre className="mt-3 whitespace-pre-wrap break-all font-mono text-xs text-ink-muted">{m.text}</pre>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
