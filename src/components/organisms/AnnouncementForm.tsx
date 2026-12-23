"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CheckboxGroupField } from "@/components/molecules/CheckboxGroupField";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { announcementSchema, type AnnouncementValues } from "@/features/announcements/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { compressPhoto } from "@/lib/browser-files";

type AnnouncementFormProps = {
  /** Left out for a new announcement. */
  id?: string;
  initial: AnnouncementValues;
  hasImage: boolean;
  blocks: SelectOption[];
  classes: SelectOption[];
  /** Given only when a church admin may choose campuses. */
  campuses?: SelectOption[];
  save: ServerAction<FormData>;
};

/** Big enough to read a poster, small enough for a slow connection. */
const IMAGE_SIDE = 1280;

export function AnnouncementForm({ id, initial, hasImage, blocks, classes, campuses, save }: AnnouncementFormProps) {
  const imageInputId = useId();
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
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
      if (image) form.set("image", image);
      if (removeImage) form.set("removeImage", "yes");
      run(form);
    });
  async function chooseImage(file: File | undefined) {
    setUnreadable(false);
    try {
      setImage(file ? await compressPhoto(file, IMAGE_SIDE) : null);
      setRemoveImage(false);
    } catch {
      setImage(null);
      setUnreadable(true);
    }
  }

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
          audience === "parents" ? "Anyone can read this without signing in. Do not include a child's name, photo or details." : undefined
        }
        error={errors.message?.message}
        {...register("message")}
      />
      <div className="grid gap-2">
        <label htmlFor={imageInputId} className="text-sm font-medium">
          Picture (optional)
        </label>
        <input
          id={imageInputId}
          type="file"
          accept="image/*"
          className="min-h-11 w-full rounded-lg border p-2 text-sm file:mr-3 file:min-h-8 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:font-medium"
          onChange={(event) => void chooseImage(event.target.files?.[0])}
        />
        {hasImage && !image ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={removeImage}
              onChange={(event) => setRemoveImage(event.target.checked)}
            />
            Remove the current picture
          </label>
        ) : null}
        <FormError message={unreadable ? "That picture could not be read. Choose a JPEG, PNG or WebP picture." : null} />
      </div>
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
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving" : "Publish"}
        </Button>
        <Button type="button" size="lg" variant="outline" disabled={pending} onClick={() => void submit(true)()}>
          Save as draft
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">With a later publish date, it waits until that day.</p>
    </form>
  );
}
