import type { ReactNode } from "react";
import { EmptyState as KitEmptyState } from "@tallyline/silver-lining/react";
import { TallyMark } from "./tally-mark";

export function EmptyState({
  title,
  detail,
  icon,
}: {
  title: string;
  detail: ReactNode;
  icon?: ReactNode;
}) {
  return <KitEmptyState title={title} reason={detail} mark={icon ?? <TallyMark size={40} quiet />} />;
}
