import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const App = lazy(() => import("@/App"));

export const Route = createFileRoute("/")({
  component: () => (
    <Suspense fallback={null}>
      <App />
    </Suspense>
  ),
});
