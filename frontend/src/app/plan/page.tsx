import { Suspense } from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";
import { PlannerWorkspaceClient } from "@/components/planner/PlannerWorkspaceClient";

export default function PlanPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={<LoadingState title="Preparing AI trip planner workspace..." />}
      >
        <PlannerWorkspaceClient />
      </Suspense>
    </SiteShell>
  );
}
