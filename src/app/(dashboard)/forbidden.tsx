import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <EmptyState
      headingLevel="h1"
      title="You do not have access to this page"
      description="If you need it for your work, ask your campus admin."
      action={
        <Button asChild>
          <Link href="/dashboard">Go to home</Link>
        </Button>
      }
    />
  );
}
