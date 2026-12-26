"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PagedItems } from "@/components/molecules/PagedItems";
import { SearchField } from "@/components/molecules/SearchField";
import { Button } from "@/components/ui/button";

export type PickableWorker = {
  workerId: string;
  name: string;
  /** What they already do at this service. */
  place: string | null;
  /** True when their other duty means they cannot be here too. */
  blocked: boolean;
};
type WorkerPickerProps = { workers: PickableWorker[]; pending: boolean; error: string | null; onAdd: (workerIds: string[]) => void };

/** Search, tick as many people as needed, then add them together. Ticks stay when the search changes. */
export function WorkerPicker({ workers, pending, error, onAdd }: WorkerPickerProps) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const term = search.trim().toLowerCase();
  const found = workers.filter((item) => item.name.toLowerCase().includes(term));
  const names = chosen.map((id) => workers.find((item) => item.workerId === id)?.name).filter(Boolean);

  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField label="Search workers" placeholder="Search by name" value={search} onValueChange={setSearch} />
      {found.length === 0 ? (
        <p className="text-sm text-muted-foreground">{workers.length === 0 ? "Everyone is already in this row." : "Nobody has that name."}</p>
      ) : (
        <PagedItems key={term} className="divide-y rounded-xl border">
          {found.map(({ workerId, name, place, blocked }) => (
            <li key={workerId}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 has-disabled:cursor-default">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  disabled={blocked || pending}
                  checked={chosen.includes(workerId)}
                  onChange={(event) => setChosen(event.target.checked ? [...chosen, workerId] : chosen.filter((id) => id !== workerId))}
                />
                <span className="min-w-0 break-words">
                  {name}
                  {place ? (
                    <span className="block text-sm text-muted-foreground">
                      {place}
                      {blocked ? ". Cannot be in a class and at reception at the same service." : null}
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </PagedItems>
      )}
      <div className="sticky -bottom-4 -mx-4 -mb-4 grid gap-3 border-t bg-popover p-4">
        <p aria-live="polite" className="line-clamp-3 text-sm break-words text-muted-foreground">
          {names.length === 0 ? "Nobody chosen yet" : `Chosen: ${names.join(", ")}`}
        </p>
        <FormError message={error} />
        <Button className="w-fit" disabled={chosen.length === 0} loading={pending} onClick={() => onAdd(chosen)}>
          {pending ? "Adding" : chosen.length === 0 ? "Add people" : `Add ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}
        </Button>
      </div>
    </div>
  );
}
