"use client";

import { Button } from "@tallyline/silver-lining/react";
import { useEffect, useRef, useState } from "react";

const COMMANDS = [
  { id: "cli", label: "CLI wizard", cmd: "npx @duketopceo/tallyline-cli setup" },
  {
    id: "docker",
    label: "Docker",
    cmd: 'git clone https://github.com/duketopceo/tallyline && cd tallyline && printf \'POSTGRES_PASSWORD=%s\\nJWT_SECRET=%s\\n\' "$(openssl rand -hex 16)" "$(openssl rand -hex 32)" > .env && docker compose -f docker-compose.selfhost.yml up -d',
  },
] as const;

type CommandId = (typeof COMMANDS)[number]["id"];

export function CopyCommand({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<CommandId>("cli");
  const [copiedId, setCopiedId] = useState<CommandId | null>(null);
  const [copyFailedId, setCopyFailedId] = useState<CommandId | null>(null);
  const modeRef = useRef<CommandId>("cli");
  const timerRef = useRef<number | null>(null);
  const current = COMMANDS.find((c) => c.id === mode)!;

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function clearFeedback() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCopiedId(null);
    setCopyFailedId(null);
  }

  async function onCopy() {
    const targetId = current.id;
    const targetCmd = current.cmd;
    clearFeedback();
    try {
      await navigator.clipboard.writeText(targetCmd);
      if (modeRef.current !== targetId) return;
      setCopiedId(targetId);
      timerRef.current = window.setTimeout(() => {
        setCopiedId((prev) => (prev === targetId ? null : prev));
        timerRef.current = null;
      }, 1800);
    } catch {
      if (modeRef.current !== targetId) return;
      setCopyFailedId(targetId);
      timerRef.current = window.setTimeout(() => {
        setCopyFailedId((prev) => (prev === targetId ? null : prev));
        timerRef.current = null;
      }, 2500);
    }
  }

  const label =
    copiedId === current.id
      ? "Copied"
      : copyFailedId === current.id
        ? "Select to copy"
        : "Copy";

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
                clearFeedback();
              }}
            >
              {c.label}
            </Button>
          ))}
          <div className="ml-auto">
            <Button size="sm" variant="ghost" onClick={() => void onCopy()}>
              {label}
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
