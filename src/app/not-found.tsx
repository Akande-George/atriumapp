import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center p-4">
      <EmptyState
        headingLevel="h1"
        title="Page not found"
        description="Check the address, or go back to the start."
        action={
          <Button asChild>
            <Link href="/">Go to start</Link>
          </Button>
        }
      />
    </main>
  );
}
