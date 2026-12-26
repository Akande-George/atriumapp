"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { WorkerPicker, type PickableWorker } from "@/components/molecules/WorkerPicker";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PersonAction = ServerAction<{ postId: string; workerId: string }>;
type ScheduleRowCardProps = {
  row: { postId: string; name: string; people: { workerId: string; name: string }[] };
  /** Everyone active in the campus. */
  workers: PickableWorker[];
  add: ServerAction<{ postId: string; workerIds: string[] }>;
  remove: PersonAction;
  makeLead: PersonAction;
  onEdit: () => void;
};

/** One row of the schedule. Every change is saved straight away. */
export function ScheduleRowCard({ row, workers, add, remove, makeLead, onEdit }: ScheduleRowCardProps) {
  const [picking, setPicking] = useState(false);
  const adding = useAction(add, { onSuccess: () => setPicking(false) });
  const removing = useAction(remove);
  const leading = useAction(makeLead);
  const pending = adding.pending || removing.pending || leading.pending;
  const { postId, name, people } = row;
  const here = new Set(people.map((item) => item.workerId));

  return (
    <li className="grid content-start gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 pt-2 font-semibold break-words">{name}</h3>
        <Button variant="ghost" onClick={onEdit} aria-label={`Edit row ${name}`}>
          Edit row
        </Button>
      </div>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody yet</p>
      ) : (
        <ul className="grid gap-1">
          {people.map((person, index) => (
            <li key={person.workerId} className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
              <span className="min-w-0 break-words">
                {person.name}
                {index === 0 && people.length > 1 ? <span className="ml-2 text-sm text-muted-foreground">Lead</span> : null}
              </span>
              <span className="ml-auto flex items-center">
                {index > 0 ? (
                  <Button
                    variant="ghost"
                    loading={leading.running?.workerId === person.workerId}
                    disabled={pending}
                    aria-label={`Make ${person.name} the lead of ${name}`}
                    onClick={() => leading.run({ postId, workerId: person.workerId })}
                  >
                    Make lead
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  loading={removing.running?.workerId === person.workerId}
                  disabled={pending}
                  aria-label={`Take ${person.name} off ${name}`}
                  onClick={() => removing.run({ postId, workerId: person.workerId })}
                >
                  <XIcon aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" className="w-fit" disabled={pending} aria-label={`Add people to ${name}`} onClick={() => setPicking(true)}>
        <PlusIcon aria-hidden />
        Add people
      </Button>
      <FormError message={removing.error ?? leading.error} />
      <FormDialog open={picking} onClose={() => setPicking(false)} title={`Add people to ${name}`} description="Choose as many as you need.">
        <WorkerPicker
          workers={workers.filter((item) => !here.has(item.workerId))}
          pending={adding.pending}
          error={adding.error}
          onAdd={(workerIds) => adding.run({ postId, workerIds })}
        />
      </FormDialog>
    </li>
  );
}
