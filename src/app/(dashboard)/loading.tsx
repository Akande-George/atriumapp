import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" className="late-enter grid gap-4">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
