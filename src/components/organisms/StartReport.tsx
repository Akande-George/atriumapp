"use client";

import { FormError } from "@/components/molecules/FormError";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type StartReportProps = { from: string; to: string; label: string; start: ServerAction<{ from: string; to: string }> };

/** Opens the draft for a period, or makes a new one. */
export function StartReport({ from, to, label, start }: StartReportProps) {
  const { run, pending, error } = useAction(start);
  return (
    <div className="grid gap-2">
      <Button className="w-fit" disabled={pending} onClick={() => run({ from, to })}>
        {pending ? "Opening" : label}
      </Button>
      <FormError message={error} />
    </div>
  );
}
