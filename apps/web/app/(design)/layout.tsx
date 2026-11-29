import { notFound } from "next/navigation";
import type { ReactNode } from "react";

// Design v1 mock screens exist for review and screenshots only. A production
// build answers 404 for every route in this group (plan U2, KTD3). U13 deletes
// the group.
export default function DesignLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
