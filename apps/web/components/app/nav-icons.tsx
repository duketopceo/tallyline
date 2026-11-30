// 16px rail icons; decorative (labels sit beside them). Glyphs come from
// the Phosphor facade — see components/app/icons.ts.
import { NAV_ICONS } from "./icons";

export function NavIcon({ name, size = 16 }: { name: string; size?: number }) {
  const Glyph = NAV_ICONS[name as keyof typeof NAV_ICONS] ?? NAV_ICONS.issues;
  return <Glyph size={size} aria-hidden className="shrink-0" />;
}

// Nav labels are text. The collapsed rail hides them, so there the icon is the only name an item
// has and is functional, not decoration (DESIGN.md, Responsive Behavior).
const RAIL_ICON: Record<string, string> = {
  overview: "overview",
  "my-issues": "my-issues",
  inbox: "inbox",
  triage: "triage",
  review: "review",
  board: "board",
  issues: "issues",
  support: "inbox",
  roadmap: "roadmap",
  cycle: "cycle",
  insights: "insights",
  activity: "activity",
  settings: "settings",
};

export function railIconFor(itemId: string): string {
  if (itemId.startsWith("project-")) return "project";
  if (itemId.startsWith("view-")) return "view";
  return RAIL_ICON[itemId] ?? "issues";
}
