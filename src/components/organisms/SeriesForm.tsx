"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { CheckboxGroupField } from "@/components/molecules/CheckboxGroupField";
import { FormError } from "@/components/molecules/FormError";
import { ImageField, type ImageChoice } from "@/components/molecules/ImageField";
import type { SelectOption } from "@/components/molecules/SelectField";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { seriesSchema, type SeriesValues } from "@/features/series/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type SeriesFormProps = {
  /** Left out for a new series. */
  id?: string;
  initial: SeriesValues;
  hasImage: boolean;
  classes: SelectOption[];
  save: ServerAction<FormData>;
};

export function SeriesForm({ id, initial, hasImage, classes, save }: SeriesFormProps) {
  const [cover, setCover] = useState<ImageChoice>({ file: null, remove: false });
  const { run, pending, error } = useAction(save);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(seriesSchema, undefined, { raw: true }), defaultValues: initial });

  const submit = handleSubmit((values) => {
    const form = new FormData();
    if (id) form.set("id", id);
    form.set("series", JSON.stringify(values));
    if (cover.file) form.set("image", cover.file);
    if (cover.remove) form.set("removeImage", "yes");
    run(form);
  });

  return (
    <form noValidate onSubmit={submit} className="grid max-w-2xl grid-cols-1 gap-6">
      <TextField label="Title" autoComplete="off" error={errors.title?.message} {...register("title")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Season (optional)" placeholder="For example, Easter" error={errors.season?.message} {...register("season")} />
        <TextField label="Theme (optional)" error={errors.theme?.message} {...register("theme")} />
        <TextField label="Start date" type="date" error={errors.startDate?.message} {...register("startDate")} />
        <TextField label="End date" type="date" error={errors.endDate?.message} {...register("endDate")} />
      </div>
      <TextAreaField label="Description (optional)" rows={4} error={errors.description?.message} {...register("description")} />
      <ImageField label="Cover picture (optional)" hasImage={hasImage} choice={cover} onChange={setCover} />
      <CheckboxGroupField legend="Classes" options={classes} error={errors.classIds?.message} {...register("classIds")} />
      <FormError message={error} />
      <Button type="submit" size="lg" className="w-fit" disabled={pending}>
        {pending ? "Saving" : "Save series"}
      </Button>
    </form>
  );
}
