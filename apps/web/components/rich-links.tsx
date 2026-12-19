"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMeta } from "@/components/app/providers";
import { Glint } from "@/components/app/ui";

// Matches issue keys (e.g. TLY-42, PACE-109), agent/member @mentions (e.g. @claude),
// or pull request references (e.g. PR#123 or #123). Keeps plain prose untouched.
const TOKEN_RE = /(@[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}\b|\b[A-Z]{2,8}-\d+\b|\bPR#\d+\b)/g;

export interface RichLinkToken {
  kind: "text" | "issue" | "mention" | "pr";
  value: string;
}

export function tokenizeRichLinks(text: string): RichLinkToken[] {
  const out: RichLinkToken[] = [];
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  for (let m = TOKEN_RE.exec(text); m !== null; m = TOKEN_RE.exec(text)) {
    if (m.index > last) out.push({ kind: "text", value: text.slice(last, m.index) });
    const raw = m[0];
    if (raw.startsWith("@")) out.push({ kind: "mention", value: raw });
    else if (raw.startsWith("PR#")) out.push({ kind: "pr", value: raw });
    else out.push({ kind: "issue", value: raw });
    last = m.index + raw.length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}

/**
 * Renders inline Macro-style pills for @mentions (with agent glint badge),
 * issue keys (links directly to /issues/KEY), and PR#N references.
 */
export function RichLinks({ text }: { text: string }): ReactNode {
  const meta = useMeta();
  const tokens = tokenizeRichLinks(text);
  if (tokens.length === 1 && tokens[0]!.kind === "text") return text;

  return tokens.map((tok, i) => {
    if (tok.kind === "text") return <span key={i}>{tok.value}</span>;
    if (tok.kind === "issue") {
      return (
        <Link
          key={i}
          href={`/issues/${tok.value}`}
          className="inline-flex items-center rounded-xs border border-lining bg-surface-2 px-1 py-0.5 font-mono text-xs text-accent hover:bg-surface-3 hover:underline"
        >
          {tok.value}
        </Link>
      );
    }
    if (tok.kind === "mention") {
      const handle = tok.value.slice(1).toLowerCase();
      const agent = meta.agents.find((a) => a.name.toLowerCase() === handle || a.name.toLowerCase().replace(/\s+/g, "-") === handle);
      const member = meta.members.find((m) => m.name.toLowerCase().replace(/\s+/g, "-") === handle || m.name.toLowerCase() === handle);
      return (
        <span
          key={i}
          title={agent ? `Agent: ${agent.name}` : member ? `Member: ${member.name}` : tok.value}
          className={`inline-flex items-center gap-1 rounded-xs border px-1 py-0.5 text-xs ${
            agent
              ? "border-lining-strong bg-surface-3 font-medium text-ink"
              : "border-lining bg-surface-2 text-ink-muted"
          }`}
        >
          {agent ? <Glint size={12} label="" /> : null}
          {tok.value}
        </span>
      );
    }
    return (
      <span
        key={i}
        className="inline-flex items-center rounded-xs border border-lining bg-surface-2 px-1 py-0.5 font-mono text-xs text-ink-muted"
      >
        {tok.value}
      </span>
    );
  });
}
