"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { lessonSchema, type LessonValues } from "@/features/series/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type LessonFormProps = {
  /** A date is asked for only when the starting values have one. */
  initial: LessonValues;
  classes: SelectOption[];
  save: ServerAction<LessonValues>;
};

export function LessonForm({ initial, classes, save }: LessonFormProps) {
  const { run, pending, error } = useAction(save);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(lessonSchema, undefined, { raw: true }), defaultValues: initial });
  return (
    <form noValidate onSubmit={handleSubmit((values) => run(values as LessonValues))} className="grid max-w-2xl grid-cols-1 gap-6">
      <TextField label="Topic" autoComplete="off" error={errors.topic?.message} {...register("topic")} />
      <div className="grid gap-4 sm:grid-cols-2">
        {initial.date === undefined ? null : <TextField label="Date" type="date" error={errors.date?.message} {...register("date")} />}
        <SelectField
          label="Class"
          placeholder="Every class in the series"
          options={classes}
          error={errors.classId?.message}
          {...register("classId")}
        />
      </div>
      <TextField label="Bible passage (optional)" error={errors.biblePassage?.message} {...register("biblePassage")} />
      <TextAreaField label="Memory verse (optional)" rows={2} error={errors.memoryVerse?.message} {...register("memoryVerse")} />
      <TextAreaField label="Aim (optional)" rows={3} error={errors.aim?.message} {...register("aim")} />
      <TextAreaField label="Activity (optional)" rows={4} error={errors.activity?.message} {...register("activity")} />
      <TextAreaField label="Materials (optional)" rows={3} error={errors.materials?.message} {...register("materials")} />
      <FormError message={error} />
      <Button type="submit" size="lg" className="w-fit" disabled={pending}>
        {pending ? "Saving" : "Save lesson"}
      </Button>
    </form>
  );
}
