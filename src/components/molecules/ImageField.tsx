"use client";

import { useId, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { compressPhoto } from "@/lib/browser-files";

export type ImageChoice = { file: File | null; remove: boolean };
type ImageFieldProps = {
  label: string;
  /** True when a picture is already saved. */
  hasImage: boolean;
  choice: ImageChoice;
  onChange: (choice: ImageChoice) => void;
};

/** Big enough to read a poster, small enough for a slow connection. */
const IMAGE_SIDE = 1280;

/** Makes the picture smaller before the form sends it. */
export function ImageField({ label, hasImage, choice, onChange }: ImageFieldProps) {
  const id = useId();
  const [unreadable, setUnreadable] = useState(false);

  async function choose(file: File | undefined) {
    setUnreadable(false);
    try {
      onChange({ file: file ? await compressPhoto(file, IMAGE_SIDE) : null, remove: false });
    } catch {
      onChange({ file: null, remove: false });
      setUnreadable(true);
    }
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="min-h-11 w-full rounded-lg border p-2 text-sm file:mr-3 file:min-h-8 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:font-medium"
        onChange={(event) => void choose(event.target.files?.[0])}
      />
      {hasImage && !choice.file ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={choice.remove}
            onChange={(event) => onChange({ file: null, remove: event.target.checked })}
          />
          Remove the current picture
        </label>
      ) : null}
      <FormError message={unreadable ? "That picture could not be read. Choose a JPEG, PNG or WebP picture." : null} />
    </div>
  );
}
