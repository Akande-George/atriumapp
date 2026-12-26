"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { Pager } from "@/components/molecules/Pager";
import { CampusForm } from "@/components/organisms/CampusForm";
import { Button } from "@/components/ui/button";
import type { CampusFormValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";

export type CampusListItem = CampusFormValues & { id: string; active: boolean; setupComplete: boolean };
type CampusListProps = {
  campuses: CampusListItem[];
  timezones: string[];
  create: ServerAction<CampusFormValues>;
  update: ServerAction<CampusFormValues & { id: string }>;
  setActive: ServerAction<{ id: string; active: boolean }>;
};

export function CampusList({ campuses, timezones, create, update, setActive }: CampusListProps) {
  const [editing, setEditing] = useState<CampusListItem | "new" | null>(null);
  const status = useAction(setActive);
  const { shown, pager } = usePages(campuses);
  const current = editing === "new" || !editing ? undefined : editing;

  return (
    <div className="grid grid-cols-1 gap-4">
      <Button className="w-fit" onClick={() => setEditing("new")}>
        <PlusIcon aria-hidden />
        Add campus
      </Button>
      <FormError message={status.error} />
      <ul className="divide-y rounded-xl border">
        {shown.map((campus) => (
          <li key={campus.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-medium">{campus.name}</p>
              <p className="text-sm text-muted-foreground">
                {campus.address} · {campus.timezone.replaceAll("_", " ")} · {campus.phoneCountryCode}
              </p>
            </div>
            <StatusDot
              tone={!campus.active ? "neutral" : campus.setupComplete ? "success" : "warning"}
              label={!campus.active ? "Turned off" : campus.setupComplete ? "Ready" : "Needs block setup"}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(campus)} aria-label={`Edit ${campus.name}`}>
                Edit
              </Button>
              <Button
                variant="ghost"
                loading={status.running?.id === campus.id}
                disabled={status.pending}
                onClick={() => status.run({ id: campus.id, active: !campus.active })}
                aria-label={`${campus.active ? "Turn off" : "Turn on"} ${campus.name}`}
              >
                {campus.active ? "Turn off" : "Turn on"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Pager {...pager} />
      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={current ? `Edit ${current.name}` : "Add campus"}
        description="A new campus needs its blocks set up before it can be used."
      >
          <CampusForm
            key={current?.id ?? "new"}
            campus={current}
            timezones={timezones}
            save={(values) => (current ? update({ ...values, id: current.id }) : create(values))}
            onSaved={() => setEditing(null)}
          />
      </FormDialog>
    </div>
  );
}
