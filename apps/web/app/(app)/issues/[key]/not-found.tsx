import { buttonClass, EmptyState } from "@tallyline/silver-lining/react";
import Link from "next/link";

export default function IssueNotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center">
      <EmptyState
        flavor="filtered"
        title="This issue is gone"
        reason="It was deleted, or this link is stale. Its history isn't recoverable."
        action={<Link href="/issues" className={buttonClass({ variant: "primary" })}>Back to issues</Link>}
      />
    </div>
  );
}
