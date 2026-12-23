import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { Button } from "@/components/ui/button";

export default function RecordNotFound() {
  return (
    <EmptyState
      headingLevel="h1"
      title="We could not find that"
      description="It may have been removed, or the link may be wrong."
      action={
        <Button asChild>
          <Link href="/dashboard">Go to home</Link>
        </Button>
      }
    />
  );
}
