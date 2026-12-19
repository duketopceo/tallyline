"use client";

import { Button } from "@tallyline/silver-lining/react";
import { useState } from "react";

const COMMANDS = [
  { id: "cli", label: "CLI wizard", cmd: "npx @tallyline/cli setup" },
  {
    id: "docker",
    label: "Docker",
    cmd: "git clone https://github.com/duketopceo/tallyline && cd tallyline && docker compose -f docker-compose.selfhost.yml up -d",
  },
] as const;

export function CopyCommand({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<"cli" | "docker">("cli");
  const [copied, setCopied] = useState(false);
  const current = COMMANDS.find((c) => c.id === mode)!;

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(current.cmd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable (insecure context): command stays selectable.
    }
  }

  return (
    <div className={compact ? "mx-auto mt-6 max-w-xl" : "w-full"}>
      <div className="overflow-hidden rounded-lg border border-lining bg-surface-1">
        <div className="flex items-center gap-1 border-b border-lining-faint bg-surface-2 px-2 py-1">
          {COMMANDS.map((c) => (
            <Button
              key={c.id}
              size="sm"
              variant={mode === c.id ? "primary" : "ghost"}
              aria-pressed={mode === c.id}
              onClick={() => {
                setMode(c.id);
                setCopied(false);
              }}
            >
              {c.label}
            </Button>
          ))}
          <div className="ml-auto">
            <Button size="sm" variant="ghost" onClick={() => void onCopy()}>
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
        <pre className="overflow-x-auto px-4 py-2.5 text-left font-mono text-xs leading-relaxed text-ink">
          <code>$ {current.cmd}</code>
        </pre>
      </div>
    </div>
  );
}
