import { PlannerApp } from "@/components/PlannerApp";
import { ErrorBoundary } from "@/components/ErrorBoundary";

export default function Home() {
  return (
    <main>
      <ErrorBoundary>
        <PlannerApp />
      </ErrorBoundary>
    </main>
  );
}
