"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type ArchiveLessonProps = { lessonId: string; archive: ServerAction<{ id: string }> };

export function ArchiveLesson({ lessonId, archive }: ArchiveLessonProps) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction(archive);
  return (
    <>
      <Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
        Archive lesson
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Archive this lesson?"
        description="It leaves the lesson plan. Other lessons stay on their dates."
      >
        <FormError message={error} />
        <Button disabled={pending} onClick={() => run({ id: lessonId })}>
          {pending ? "Archiving" : "Yes, archive it"}
        </Button>
      </FormDialog>
    </>
  );
}
