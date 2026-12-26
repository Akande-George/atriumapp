"use client";

import { useId, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { compressPhoto } from "@/lib/browser-files";

type PhotoUploadProps = {
  target: string;
  id: string;
  initials: string;
  photoFileId: string | null;
  /** Says whose photo it is, for screen readers. */
  label: string;
  /** Left out when this person may not change the photo, or there is no photo consent. */
  save?: ServerAction<FormData>;
};

export function PhotoUpload({ target, id, initials, photoFileId, label, save }: PhotoUploadProps) {
  const inputId = useId();
  const [unreadable, setUnreadable] = useState(false);
  const { run, pending, running, error } = useAction(save ?? (async () => ({ ok: false as const, message: "" })), { success: "Photo saved" });

  const removing = running !== null && !running.has("photo");

  function send(photo: File | null) {
    const form = new FormData();
    form.set("target", target);
    form.set("id", id);
    if (photo) form.set("photo", photo);
    run(form);
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setUnreadable(false);
    try {
      send(await compressPhoto(file));
    } catch {
      setUnreadable(true);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar className="size-16">
          {photoFileId ? <AvatarImage src={`/files/${photoFileId}`} alt={`Photo of ${label}`} /> : null}
          <AvatarFallback className="text-lg">{initials}</AvatarFallback>
        </Avatar>
        {save ? (
          <>
            <label
              htmlFor={inputId}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium focus-within:ring-3 focus-within:ring-ring hover:bg-muted"
            >
              {pending && !removing ? <Spinner aria-hidden /> : null}
              <span>
                {pending && !removing ? "Saving" : photoFileId ? "Change photo" : "Add photo"}
                <span className="sr-only"> of {label}</span>
              </span>
              <input
                id={inputId}
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={pending}
                onChange={(event) => {
                  void choose(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
            {photoFileId ? (
              <Button variant="ghost" loading={removing} disabled={pending} onClick={() => send(null)} aria-label={`Remove the photo of ${label}`}>
                Remove
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
      <FormError message={unreadable ? "That photo could not be read. Choose a JPEG, PNG or WebP photo." : error} />
    </div>
  );
}
