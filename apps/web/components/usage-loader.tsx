"use client";

import dynamic from "next/dynamic";
import { LoadingState } from "./loading-state";
import type { UsageDay } from "./usage-charts";

// ssr:false keeps the charts out of the initial bundle, like insights (R10)
const UsageCharts = dynamic(() => import("./usage-charts").then((m) => m.UsageCharts), {
  ssr: false,
  loading: () => <LoadingState label="loading charts…" />,
});

export function UsageLoader({ daily }: { daily: UsageDay[] }) {
  return <UsageCharts daily={daily} />;
}
