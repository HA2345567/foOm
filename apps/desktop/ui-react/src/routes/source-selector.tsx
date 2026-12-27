import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { TooltipProvider } from "@/components/ui/tooltip";

const SourceSelector = lazy(() =>
  import("@/components/launch/SourceSelector").then((m) => ({ default: m.SourceSelector })),
);

export const Route = createFileRoute("/source-selector")({
  component: SourceSelectorWindow,
});

function SourceSelectorWindow() {
  return (
    <TooltipProvider>
      <Suspense fallback={null}>
        <SourceSelector />
      </Suspense>
    </TooltipProvider>
  );
}
