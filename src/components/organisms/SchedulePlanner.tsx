"use client";

import { type ComponentProps, type ReactNode, useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { PageSection } from "@/components/molecules/PageSection";
import { ScheduleRowCard } from "@/components/molecules/ScheduleRowCard";
import { ScheduleRowForm } from "@/components/organisms/ScheduleRowForm";
import { Button } from "@/components/ui/button";
import type { PostKind } from "@/types";

type CardProps = ComponentProps<typeof ScheduleRowCard>;
type FormProps = ComponentProps<typeof ScheduleRowForm>;
type Row = CardProps["row"] & { kind: PostKind; classIds: string[]; blockId: string | null };
type SchedulePlannerProps = Pick<FormProps, "serviceId" | "classes" | "blocks"> &
  Pick<CardProps, "add" | "remove" | "makeLead"> & {
    rows: Row[];
    workers: (Omit<CardProps["workers"][number], "blocked"> & { hasAccount: boolean })[];
    savePost: FormProps["save"];
    removePost: FormProps["remove"];
    /** Beside "Add a row". */
    copy: ReactNode;
  };

export function SchedulePlanner({ serviceId, rows, workers, classes, blocks, add, remove, makeLead, savePost, removePost, copy }: SchedulePlannerProps) {
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const row = editing === "new" || !editing ? undefined : editing;
  const free = workers.filter((item) => !item.place);
  const noAccount = workers.filter((item) => item.place && !item.hasAccount);
  const inKind = (kind: PostKind) => new Set(rows.filter((item) => item.kind === kind).flatMap((item) => item.people.map((person) => person.workerId)));
  /** Nobody can be in a class and at reception at the same service. The server checks this too. */
  const blockedFrom: Partial<Record<PostKind, Set<string>>> = { class: inKind("reception"), reception: inKind("class") };
  const names = (list: typeof workers) => list.map((item) => item.name).join(", ");

  return (
    <PageSection
      title="Who serves where"
      description="Each change is saved straight away. The first person in a row leads it. Someone can be in more than one row."
      action={
        <div className="flex flex-wrap gap-3">
          {copy}
          <Button variant="outline" onClick={() => setEditing("new")}>
            Add a row
          </Button>
        </div>
      }
    >
      <ul className="grid gap-4 md:grid-cols-2">
        {rows.map((item) => (
          <ScheduleRowCard
            key={item.postId}
            row={item}
            workers={workers.map((worker) => ({ ...worker, blocked: blockedFrom[item.kind]?.has(worker.workerId) ?? false }))}
            add={add}
            remove={remove}
            makeLead={makeLead}
            onEdit={() => setEditing(item)}
          />
        ))}
      </ul>
      <div className="grid gap-2 text-sm text-muted-foreground">
        <p>{free.length === 0 ? "Everyone is on the schedule." : `Not on this schedule (${free.length}): ${names(free)}`}</p>
        {noAccount.length > 0 ? (
          <p>No sign-in account, so they cannot use the app on the day: {names(noAccount)}. An admin can link one under &quot;Workers&quot;.</p>
        ) : null}
      </div>
      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={row ? `Edit ${row.name}` : "Add a row"}
        description={row ? "The people in it stay." : "A class, a door manager, the reception or another job."}
      >
        <ScheduleRowForm
          key={row?.postId ?? "new"}
          serviceId={serviceId}
          row={row && { postId: row.postId, values: { kind: row.kind, name: row.kind === "class" ? "" : row.name, classIds: row.classIds, blockId: row.blockId ?? "" } }}
          classes={classes}
          blocks={blocks}
          save={savePost}
          remove={removePost}
          onDone={() => setEditing(null)}
        />
      </FormDialog>
    </PageSection>
  );
}
