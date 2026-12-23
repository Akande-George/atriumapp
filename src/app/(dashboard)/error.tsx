"use client";

import { EmptyState } from "@/components/molecules/EmptyState";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <EmptyState
      headingLevel="h1"
      title="This page did not load"
      description="Check the connection and try again. Nothing you saved has been lost."
      action={<Button onClick={() => retry()}>Try again</Button>}
    />
  );
}
