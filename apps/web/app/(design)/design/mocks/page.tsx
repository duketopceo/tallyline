import Link from "next/link";
import type { Metadata } from "next";
import { MOCK_SCREENS } from "@/lib/design-fixtures";

export const metadata: Metadata = { title: "Design v1 mocks", robots: { index: false } };

export default function MocksIndex() {
  return (
    <main className="mx-auto max-w-[720px] px-4 py-6">
      <h1 className="text-2xl font-semibold text-ink">Design v1 mocks</h1>
      <p className="mt-1 text-body text-ink-subtle">Fixture data only. These routes return 404 in production builds.</p>
      <ul className="mt-4 border-t border-lining-faint">
        {MOCK_SCREENS.map((s) => (
          <li key={s.slug} className="border-b border-lining-faint">
            <Link
              href={`/design/mocks/${s.slug}`}
              className="flex min-h-9 items-center gap-3 text-body transition-colors hover:bg-surface-1"
            >
              <span className="w-40 shrink-0 font-mono text-xs text-ink-subtle">{s.slug}</span>
              <span className="min-w-0 truncate text-ink">{s.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
