"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CheckboxGroupField } from "@/components/molecules/CheckboxGroupField";
import { FormError } from "@/components/molecules/FormError";
import { ImageField, type ImageChoice } from "@/components/molecules/ImageField";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { announcementSchema, type AnnouncementValues } from "@/features/announcements/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type AnnouncementFormProps = {
  /** Left out for a new announcement. */
  id?: string;
  initial: AnnouncementValues;
  hasImage: boolean;
  blocks: SelectOption[];
  classes: SelectOption[];
  /** Given only when a head admin may choose campuses. */
  campuses?: SelectOption[];
  save: ServerAction<FormData>;
};

export function AnnouncementForm({ id, initial, hasImage, blocks, classes, campuses, save }: AnnouncementFormProps) {
  const [picture, setPicture] = useState<ImageChoice>({ file: null, remove: false });
  const [asDraft, setAsDraft] = useState(false);
  const { run, pending, error } = useAction(save);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(announcementSchema, undefined, { raw: true }), defaultValues: initial });
  const audience = useWatch({ control, name: "audience" });

  const submit = (isDraft: boolean) =>
    handleSubmit((values) => {
      const form = new FormData();
      if (id) form.set("id", id);
      form.set("announcement", JSON.stringify({ ...values, isDraft }));
      if (picture.file) form.set("image", picture.file);
      if (picture.remove) form.set("removeImage", "yes");
      setAsDraft(isDraft);
      run(form);
    });

  return (
    <form noValidate onSubmit={submit(false)} className="grid max-w-2xl grid-cols-1 gap-6">
      {campuses ? (
        <CheckboxGroupField
          legend="Campuses (leave all empty to send to every campus)"
          options={campuses}
          error={errors.campusIds?.message}
          {...register("campusIds")}
        />
      ) : null}
      <SelectField
        label="Who is it for?"
        options={[
          { value: "workers", label: "All workers" },
          ...(blocks.length > 0 ? [{ value: "block", label: "Workers in one block" }] : []),
          { value: "class", label: "Workers in one class" },
          { value: "parents", label: "Parents" },
        ]}
        {...register("audience")}
      />
      {audience === "block" ? (
        <SelectField label="Block" placeholder="Choose a block" options={blocks} error={errors.blockId?.message} {...register("blockId")} />
      ) : null}
      {audience === "class" ? (
        <SelectField label="Class" placeholder="Choose a class" options={classes} error={errors.classId?.message} {...register("classId")} />
      ) : null}
      <TextField label="Title" autoComplete="off" error={errors.title?.message} {...register("title")} />
      <TextAreaField
        label="Message"
        rows={6}
        description={
          audience === "parents" ? "Shown on the kiosk, again when parents collect their children, and on the parents' page. Anyone can read this without signing in. Do not include a child's name, photo or details." : undefined
        }
        error={errors.message?.message}
        {...register("message")}
      />
      <ImageField label="Picture (optional)" hasImage={hasImage} choice={picture} onChange={setPicture} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Publish date" type="date" error={errors.publishOn?.message} {...register("publishOn")} />
        <TextField
          label="Last day (optional)"
          type="date"
          description="It is hidden after this day."
          error={errors.expiresOn?.message}
          {...register("expiresOn")}
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 accent-primary" {...register("pinned")} />
        Pin to the top
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" loading={pending && !asDraft} disabled={pending}>
          {pending && !asDraft ? "Saving" : "Publish"}
        </Button>
        <Button type="button" size="lg" variant="outline" loading={pending && asDraft} disabled={pending} onClick={() => void submit(true)()}>
          {pending && asDraft ? "Saving" : "Save as draft"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">With a later publish date, it waits until that day.</p>
    </form>
  );
}
