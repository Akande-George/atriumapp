"use client";

import { FormError } from "@/components/molecules/FormError";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type WorkerStatusProps = {
  workerId: string;
  status: "active" | "inactive";
  setStatus: ServerAction<{ id: string; status: "active" | "inactive" }>;
};

export function WorkerStatus({ workerId, status, setStatus }: WorkerStatusProps) {
  const isActive = status === "active";
  const { run, pending, error } = useAction(setStatus, { success: isActive ? "Worker is now inactive" : "Worker is active again" });
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        {isActive
          ? "An inactive worker leaves the attendance list. Their history is kept. This does not change their sign-in account."
          : "This worker is not on the attendance list."}
      </p>
      <FormError message={error} />
      <Button variant="outline" className="w-fit" disabled={pending} onClick={() => run({ id: workerId, status: isActive ? "inactive" : "active" })}>
        {pending ? "Saving" : isActive ? "Make inactive" : "Make active"}
      </Button>
    </div>
  );
}
