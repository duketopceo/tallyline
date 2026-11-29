import { notFound } from "next/navigation";
import { FollowDetailScreen, FollowScreen, type FollowVariant } from "@/components/design-mocks/follow";
import {
  BoardScreen,
  IssueDetailScreen,
  IssuesScreen,
  OverviewScreen,
  RoadmapScreen,
  SettingsScreen,
} from "@/components/design-mocks/screens";
import { isMockScreen, type MockScreenSlug } from "@/lib/design-fixtures";

const FOLLOW_VARIANTS: Partial<Record<MockScreenSlug, FollowVariant>> = {
  follow: "default",
  "follow-loading": "loading",
  "follow-empty": "empty",
  "follow-error": "error",
  "follow-error-core": "error-core",
  "follow-ci-permission": "ci-permission",
  "follow-no-repo": "no-repo",
};

export default async function MockScreenPage({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  if (!isMockScreen(screen)) notFound();
  const variant = FOLLOW_VARIANTS[screen];
  if (variant) return <FollowScreen variant={variant} />;
  switch (screen) {
    case "follow-detail":
      return <FollowDetailScreen />;
    case "overview":
      return <OverviewScreen />;
    case "issues":
      return <IssuesScreen />;
    case "issue-detail":
      return <IssueDetailScreen />;
    case "board":
      return <BoardScreen />;
    case "roadmap":
      return <RoadmapScreen />;
    case "settings":
      return <SettingsScreen />;
    default:
      notFound();
  }
}
