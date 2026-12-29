"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Checkbox, EmptyState, Input, Notice, Section, Select } from "@tallyline/silver-lining/react";
import { StatusBadge } from "@/components/follow/atoms";

export interface CycleRow {
  id: string;
  number: number;
  name: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  teamId: string;
}

export interface TeamRow {
  id: string;
  key: string;
  name: string;
  cycleAutoEnabled?: boolean;
  cycleLengthDays?: number;
  cycleStartWeekday?: number;
  cycleUpcomingCount?: number;
  timezone?: string | null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function AutoSchedule({ team }: { team: TeamRow }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(team.cycleAutoEnabled ?? false);
  const [length, setLength] = useState(team.cycleLengthDays ?? 7);
  const [weekday, setWeekday] = useState(team.cycleStartWeekday ?? 1);
  const [ahead, setAhead] = useState(team.cycleUpcomingCount ?? 2);
  const [tz, setTz] = useState(team.timezone ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/teams/${team.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        cycleAutoEnabled: enabled,
        cycleLengthDays: length,
        cycleStartWeekday: weekday,
        cycleUpcomingCount: ahead,
        timezone: tz.trim() === "" ? null : tz.trim(),
      }),
    });
    setBusy(false);
    if (res.ok) {
      setMsg("Saved");
      router.refresh();
    } else {
      setMsg(await err(res, "could not save"));
    }
  }

  return (
    <form
      className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <span className="w-10 pb-1.5 font-mono text-xs text-ink">{team.key}</span>
      <Checkbox label="Auto-schedule" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
      <Select label="Starts" size="sm" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
        {WEEKDAYS.map((w, i) => (
          <option key={w} value={i}>{w}</option>
        ))}
      </Select>
      <div className="w-16">
        <Input label="Days" size="sm" type="number" min={1} max={28} value={length} onChange={(e) => setLength(Number(e.target.value))} className="tabular-nums" />
      </div>
      <div className="w-20">
        <Input label="Upcoming" size="sm" type="number" min={1} max={6} value={ahead} onChange={(e) => setAhead(Number(e.target.value))} className="tabular-nums" />
      </div>
      <div className="w-40">
        <Input label="Timezone" size="sm" value={tz} onChange={(e) => setTz(e.target.value)} placeholder="UTC" maxLength={64} className="font-mono" />
      </div>
      <Button type="submit" variant="primary" size="sm" loading={busy} loadingLabel="Saving…">
        Save
      </Button>
      {msg && <span role="status" className="text-xs text-ink-subtle">{msg}</span>}
    </form>
  );
}

const day = (d: string) => d.slice(0, 10);

async function err(res: Response, fallback: string) {
  const d = (await res.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  return d?.error?.message ?? fallback;
}

export function CyclesSettings({
  cycles,
  teams,
}: {
  cycles: CycleRow[];
  teams: TeamRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [teamKey, setTeamKey] = useState(teams[0]?.key ?? "");
  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [active, setActive] = useState(false);
  const teamName = (id: string) => teams.find((t) => t.id === id)?.key ?? "?";

  async function run(
    path: string,
    init: RequestInit,
    fallback: string,
    busyKey = "form",
  ) {
    setBusy(busyKey);
    setError(null);
    const res = await fetch(path, init);
    setBusy(null);
    if (res.ok) {
      router.refresh();
      return true;
    }
    setError(await err(res, fallback));
    return false;
  }

  async function create() {
    if (busy === "form" || !teamKey || !startsAt || !endsAt) return;
    const ok = await run(
      "/api/cycles",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          teamKey,
          ...(name.trim() ? { name: name.trim() } : {}),
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          isActive: active,
        }),
      },
      "could not create cycle",
    );
    if (ok) {
      setName("");
      setStartsAt("");
      setEndsAt("");
      setActive(false);
    }
  }

  async function patch(c: CycleRow, body: Record<string, unknown>) {
    await run(
      `/api/cycles/${c.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      "could not update cycle",
      c.id,
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl p-4">
      {error && (
        <div className="mb-3">
          <Notice tone="error" title={error} />
        </div>
      )}

      <Section
        title="Weekly auto-schedule"
        hint="Keeps the current cycle and the next few ready, starting at local midnight in the timezone below (UTC when empty)."
        className="mb-4"
      >
        <div className="mt-2 divide-y divide-lining-faint">
          {teams.map((t) => (
            <AutoSchedule key={`${t.id}:${t.cycleAutoEnabled}:${t.cycleLengthDays}:${t.cycleStartWeekday}:${t.cycleUpcomingCount}:${t.timezone}`} team={t} />
          ))}
        </div>
      </Section>

      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        {teams.length > 1 && (
          <Select label="Team" labelHidden value={teamKey} onChange={(e) => setTeamKey(e.target.value)} className="font-mono">
            {teams.map((t) => (
              <option key={t.id} value={t.key}>
                {t.key}
              </option>
            ))}
          </Select>
        )}
        <div className="min-w-0 flex-1 basis-36">
          <Input
            label="Name (optional)"
            labelHidden
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (optional)"
            maxLength={120}
          />
        </div>
        <Input
          label="Starts on"
          labelHidden
          type="date"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          required
          className="font-mono tabular-nums"
        />
        <Input
          label="Ends on"
          labelHidden
          type="date"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          required
          className="font-mono tabular-nums"
        />
        <Checkbox label="active" checked={active} onChange={(e) => setActive(e.target.checked)} />
        <Button type="submit" variant="primary" disabled={busy === "form" || !teamKey || !startsAt || !endsAt}>
          Add cycle
        </Button>
      </form>

      {cycles.length === 0 ? (
        <EmptyState
          title="No cycles yet"
          reason={
            <>
              A cycle is a dated work window per team. The Cycle view (<kbd className="font-mono">g c</kbd>) scopes issues to it.
            </>
          }
        />
      ) : (
        <ul className="divide-y divide-lining-faint border-y border-lining-faint">
          {cycles.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span
                  className="block truncate text-body text-ink"
                  title={`${teamName(c.teamId)} #${c.number}${c.name ? ` — ${c.name}` : ""}`}
                >
                  {teamName(c.teamId)} #{c.number}
                  {c.name ? ` — ${c.name}` : ""}
                </span>
                <span className="block font-mono text-xs tabular-nums text-ink-tertiary">
                  {day(c.startsAt)} → {day(c.endsAt)}
                </span>
              </span>
              {c.isActive && <StatusBadge tone="healthy" label="active" />}
              {!c.isActive && (
                <Button variant="ghost" size="sm" onClick={() => void patch(c, { isActive: true })} disabled={busy === c.id}>
                  activate
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  void run(
                    `/api/cycles/${c.id}/complete`,
                    { method: "POST" },
                    "could not complete cycle",
                    c.id,
                  )
                }
                disabled={busy === c.id}
              >
                complete
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() =>
                  void run(
                    `/api/cycles/${c.id}`,
                    { method: "DELETE" },
                    "could not delete cycle",
                    c.id,
                  )
                }
                disabled={busy === c.id}
              >
                delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
