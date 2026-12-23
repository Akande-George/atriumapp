"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type SeriesActionsProps = {
  seriesId: string;
  title: string;
  startDate: string;
  duplicate: ServerAction<{ id: string; title: string; startDate: string }>;
  /** Church admins only, for a series that belongs to one campus. */
  share?: ServerAction<{ id: string }>;
  /** Left out for people who may not change this series. */
  archive?: ServerAction<{ id: string }>;
};

export function SeriesActions({ seriesId, title, startDate, duplicate, share, archive }: SeriesActionsProps) {
  const [open, setOpen] = useState<"duplicate" | "share" | "archive" | null>(null);
  const hide = () => setOpen(null);
  const none = async () => ({ ok: false as const, message: "" });
  const copying = useAction(duplicate);
  const sharing = useAction(share ?? none, { success: "Shared with all campuses", onSuccess: hide });
  const archiving = useAction(archive ?? none);

  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="outline" onClick={() => setOpen("duplicate")}>
        Duplicate
      </Button>
      {share ? (
        <Button variant="outline" onClick={() => setOpen("share")}>
          Share with all campuses
        </Button>
      ) : null}
      {archive ? (
        <Button variant="ghost" onClick={() => setOpen("archive")}>
          Archive
        </Button>
      ) : null}

      <FormDialog
        open={open === "duplicate"}
        onClose={hide}
        title="Duplicate this series"
        description="Lessons and files are copied. Dates move to fit the new start date."
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            copying.run({ id: seriesId, title: String(form.get("title")), startDate: String(form.get("startDate")) });
          }}
        >
          <TextField label="Title" name="title" defaultValue={`${title} (copy)`} required maxLength={100} />
          <TextField label="Start date" name="startDate" type="date" defaultValue={startDate} required />
          <FormError message={copying.error} />
          <Button type="submit" disabled={copying.pending}>
            {copying.pending ? "Copying" : "Make a copy"}
          </Button>
        </form>
      </FormDialog>
      <FormDialog
        open={open === "share"}
        onClose={hide}
        title="Share with all campuses?"
        description="Every campus will see this series and set its own dates and teachers. After this, only a church admin can change the lessons."
      >
        <FormError message={sharing.error} />
        <Button disabled={sharing.pending} onClick={() => sharing.run({ id: seriesId })}>
          {sharing.pending ? "Sharing" : "Share series"}
        </Button>
      </FormDialog>
      <FormDialog
        open={open === "archive"}
        onClose={hide}
        title="Archive this series?"
        description="It leaves the lesson plan. Submitted reports keep what was taught."
      >
        <FormError message={archiving.error} />
        <Button disabled={archiving.pending} onClick={() => archiving.run({ id: seriesId })}>
          {archiving.pending ? "Archiving" : "Archive series"}
        </Button>
      </FormDialog>
    </div>
  );
}
