"use client";

import { DetailList } from "@/components/molecules/DetailList";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type WorkerDeleteProps = {
  /** Enough to tell two records of the same person apart. */
  worker: { id: string; fullName: string; roleTitle: string; phone: string; percentage: number | null; hasAccount: boolean };
  deleteWorker: ServerAction<{ id: string }>;
  onClose: () => void;
};

/** Asks before a worker is deleted for good. */
export function WorkerDelete({ worker, deleteWorker, onClose }: WorkerDeleteProps) {
  const { run, pending, error } = useAction(deleteWorker, { success: "Worker deleted", onSuccess: onClose });
  return (
    <FormDialog open onClose={onClose} title={`Delete ${worker.fullName}?`} description="This cannot be undone.">
      <DetailList
        items={[
          { label: "Role", value: worker.roleTitle },
          { label: "Phone", value: worker.phone },
          { label: "Attendance", value: worker.percentage === null ? "None yet" : `${worker.percentage}%` },
          { label: "Sign-in account", value: worker.hasAccount ? "Linked" : "None" },
        ]}
      />
      <p className="text-sm">
        Their attendance, photo and places on every schedule are deleted too, so past totals can change. If they have only stopped serving, open their
        record and choose &quot;Make inactive&quot; instead.
      </p>
      {worker.hasAccount ? <p className="text-sm">Their sign-in account stays. Turn it off under &quot;Atrium Leaders&quot; if they should not sign in.</p> : null}
      <FormError message={error} />
      <div className="flex flex-wrap gap-3">
        <Button variant="destructive" loading={pending} onClick={() => run({ id: worker.id })}>
          {pending ? "Deleting" : "Delete worker"}
        </Button>
        <Button variant="outline" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </FormDialog>
  );
}
