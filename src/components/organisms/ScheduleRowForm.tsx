"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { CheckboxGroupField } from "@/components/molecules/CheckboxGroupField";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { postSchema, type PostValues } from "@/features/schedules/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { POST_KIND_LABELS } from "@/lib/labels";
import type { PostKind } from "@/types";

type ScheduleRowFormProps = {
  serviceId: string;
  /** Left out for a new row. */
  row?: { postId: string; values: PostValues };
  kinds: PostKind[];
  classes: SelectOption[];
  blocks: SelectOption[];
  save: ServerAction<{ serviceId: string; postId: string | null; post: PostValues }>;
  remove: ServerAction<{ postId: string }>;
  onDone: () => void;
};

export function ScheduleRowForm({ serviceId, row, kinds, classes, blocks, save, remove, onDone }: ScheduleRowFormProps) {
  const saving = useAction(save, { onSuccess: onDone });
  const removing = useAction(remove, { success: "Row removed", onSuccess: onDone });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(postSchema, undefined, { raw: true }),
    defaultValues: row?.values ?? { kind: "other", name: "", classIds: [], blockId: "" },
  });
  const kind = useWatch({ control, name: "kind" });
  const pending = saving.pending || removing.pending;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((post) => saving.run({ serviceId, postId: row?.postId ?? null, post: post as PostValues }))}
      className="grid grid-cols-1 gap-4"
    >
      {row ? null : (
        <SelectField label="Kind of row" options={kinds.map((value) => ({ value, label: POST_KIND_LABELS[value] }))} {...register("kind")} />
      )}
      {kind === "class" ? (
        <>
          <CheckboxGroupField legend="Classes in this row" options={classes} error={errors.classIds?.message} {...register("classIds")} />
          <p className="text-sm text-muted-foreground">Choose more than one to join classes. A class leaves the row it was in.</p>
        </>
      ) : (
        <>
          <TextField label="Name" description="For example, Reception 1" autoComplete="off" error={errors.name?.message} {...register("name")} />
          {blocks.length > 1 || row?.values.blockId ? (
            <SelectField label="Block" placeholder="The whole campus" options={blocks} error={errors.blockId?.message} {...register("blockId")} />
          ) : null}
        </>
      )}
      {kind === "reception" ? (
        <p className="text-sm text-muted-foreground">Someone at reception can sign families in and register first-timers while the service is open.</p>
      ) : null}
      <FormError message={saving.error ?? removing.error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {saving.pending ? "Saving" : row ? "Save row" : "Add row"}
        </Button>
        {row ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => removing.run({ postId: row.postId })}>
            Remove row
          </Button>
        ) : null}
      </div>
    </form>
  );
}
