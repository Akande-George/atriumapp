"use client";

import { FileDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { LESSON_FILE_ACCEPT, MAX_LESSON_FILE_BYTES } from "@/lib/lesson-file-type";

type LessonFilesProps = {
  lessonId: string;
  files: { id: string; name: string; size: number }[];
  /** Left out for people who may only download. */
  add?: ServerAction<FormData>;
  remove?: ServerAction<{ id: string; fileId: string }>;
};

const sizeText = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

export function LessonFiles({ lessonId, files, add, remove }: LessonFilesProps) {
  const inputId = useId();
  const [tooLarge, setTooLarge] = useState(false);
  const none = async () => ({ ok: false as const, message: "" });
  const adding = useAction(add ?? none, { success: "File added" });
  const removing = useAction(remove ?? none, { success: "File removed" });

  function send(file: File | undefined) {
    if (!file) return;
    const large = file.size > MAX_LESSON_FILE_BYTES;
    setTooLarge(large);
    if (large) return;
    const form = new FormData();
    form.set("id", lessonId);
    form.set("file", file);
    adding.run(form);
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {files.length === 0 ? <p className="text-muted-foreground">No files yet.</p> : null}
      {files.length > 0 ? (
        <ul className="divide-y rounded-xl border">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center gap-x-4 px-4 py-2">
              <a
                href={`/files/${file.id}`}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 font-medium underline-offset-4 hover:underline"
              >
                <FileDownIcon aria-hidden className="size-5 shrink-0" />
                <span className="min-w-0 break-words">{file.name}</span>
                <span className="shrink-0 text-sm font-normal text-muted-foreground">{sizeText(file.size)}</span>
              </a>
              {remove ? (
                <Button
                  variant="ghost"
                  loading={removing.running?.fileId === file.id}
                  disabled={removing.pending}
                  onClick={() => removing.run({ id: lessonId, fileId: file.id })}
                  aria-label={`Remove ${file.name}`}
                >
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {add ? (
        <div className="grid gap-2">
          <label
            htmlFor={inputId}
            className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium focus-within:ring-3 focus-within:ring-ring hover:bg-muted"
          >
            {adding.pending ? <Spinner aria-hidden /> : null}
            {adding.pending ? "Uploading" : "Add a file"}
            <input
              id={inputId}
              type="file"
              accept={LESSON_FILE_ACCEPT}
              className="sr-only"
              disabled={adding.pending}
              onChange={(event) => {
                send(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <p className="text-sm text-muted-foreground">PDF, Word, PowerPoint or picture, up to 4 MB. Do not add children&apos;s details or photos.</p>
        </div>
      ) : null}
      <FormError message={tooLarge ? "That file is too large. The limit is 4 MB." : (adding.error ?? removing.error)} />
    </div>
  );
}
