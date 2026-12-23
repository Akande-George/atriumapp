"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { classListSchema, type ClassListValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type ClassListFormProps = { classes: ClassListValues["classes"]; save: ServerAction<ClassListValues> };

export function ClassListForm({ classes, save }: ClassListFormProps) {
  const { run, pending, error } = useAction(save, { success: "Class list saved" });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ClassListValues>({ resolver: zodResolver(classListSchema), defaultValues: { classes } });

  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values))} className="grid grid-cols-1 gap-6">
      <ul className="divide-y rounded-xl border">
        {classes.map((item, index) => {
          const problems = errors.classes?.[index];
          return (
            <li key={item.id} className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-[1fr_8rem_8rem]">
              <div className="col-span-2 sm:col-span-1">
                <TextField label="Class name" error={problems?.name?.message} {...register(`classes.${index}.name`)} />
              </div>
              <TextField label="From age" type="number" min={0} error={problems?.fromAge?.message} {...register(`classes.${index}.fromAge`, { valueAsNumber: true })} />
              <TextField label="Up to age" type="number" min={1} error={problems?.upToAge?.message} {...register(`classes.${index}.upToAge`, { valueAsNumber: true })} />
            </li>
          );
        })}
      </ul>
      <FormError message={error} />
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending ? "Saving" : "Save class list"}
      </Button>
    </form>
  );
}
