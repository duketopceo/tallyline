import { AuthSkeleton } from "@/components/auth-route-states";

export default function Loading() {
  return <AuthSkeleton label="Loading Authorization" fields={1} />;
}
