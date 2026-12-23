"use client";

import { XIcon } from "lucide-react";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PersonAction = ServerAction<{ postId: string; workerId: string }>;
type ScheduleRowCardProps = {
  row: { postId: string; name: string; people: { workerId: string; name: string }[]; canChange: boolean };
  /** Everyone active in the campus, with what they already do at this service. */
  workers: { workerId: string; name: string; place: string | null }[];
  add: PersonAction;
  remove: PersonAction;
  makeLead: PersonAction;
  onEdit: () => void;
};

/** One row of the schedule. Every change is saved straight away. */
export function ScheduleRowCard({ row, workers, add, remove, makeLead, onEdit }: ScheduleRowCardProps) {
  const adding = useAction(add);
  const removing = useAction(remove);
  const leading = useAction(makeLead);
  const pending = adding.pending || removing.pending || leading.pending;
  const { postId, name, people, canChange } = row;
  const here = new Set(people.map((item) => item.workerId));

  return (
    <li className="grid content-start gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 pt-2 font-semibold break-words">{name}</h3>
        {canChange ? (
          <Button variant="ghost" onClick={onEdit} aria-label={`Edit row ${name}`}>
            Edit row
          </Button>
        ) : null}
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
              {canChange ? (
                <span className="ml-auto flex items-center">
                  {index > 0 ? (
                    <Button
                      variant="ghost"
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
                    disabled={pending}
                    aria-label={`Take ${person.name} off ${name}`}
                    onClick={() => removing.run({ postId, workerId: person.workerId })}
                  >
                    <XIcon aria-hidden />
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canChange ? (
        <SelectField
          label={`Add someone to ${name}`}
          hideLabel
          placeholder={adding.pending ? "Saving" : "Add someone"}
          value=""
          disabled={pending}
          options={workers
            .filter((item) => !here.has(item.workerId))
            .map((item) => ({ value: item.workerId, label: item.place ? `${item.name} (${item.place})` : item.name }))}
          onChange={(event) => event.target.value && adding.run({ postId, workerId: event.target.value })}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Another coordinator or an admin plans this row.</p>
      )}
      <FormError message={adding.error ?? removing.error ?? leading.error} />
    </li>
  );
}
