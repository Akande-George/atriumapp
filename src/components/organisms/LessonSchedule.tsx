"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import type { LessonStatus } from "@/types";

type LessonScheduleProps = {
  lessonId: string;
  date: string;
  status: LessonStatus;
  teacherWorkerId: string | null;
  workers: SelectOption[];
  setTeacher: ServerAction<{ id: string; workerId: string | null }>;
  setTaught: ServerAction<{ id: string; taught: boolean }>;
  move: ServerAction<{ id: string; date: string; shiftLater: boolean }, number>;
};

/** This campus's own plan for a lesson. The words of a shared lesson stay the same everywhere. */
export function LessonSchedule({ lessonId, date, status, teacherWorkerId, workers, setTeacher, setTaught, move }: LessonScheduleProps) {
  const [moving, setMoving] = useState(false);
  const teacher = useAction(setTeacher, { success: "Teacher saved" });
  const taught = useAction(setTaught, { success: status === "taught" ? "Marked as planned" : "Marked as taught" });
  const moved = useAction(move, {
    onSuccess: (count) => {
      setMoving(false);
      toast.success(count === 1 ? "Lesson moved" : `${count} lessons moved`);
    },
  });

  return (
    <div className="grid max-w-md grid-cols-1 gap-4">
      <SelectField
        label="Teacher"
        placeholder="Not chosen yet"
        options={workers}
        value={teacherWorkerId ?? ""}
        disabled={teacher.pending}
        onChange={(event) => teacher.run({ id: lessonId, workerId: event.target.value || null })}
      />
      <FormError message={teacher.error ?? taught.error} />
      <div className="flex flex-wrap gap-3">
        <Button
          variant={status === "taught" ? "outline" : "default"}
          disabled={taught.pending}
          onClick={() => taught.run({ id: lessonId, taught: status !== "taught" })}
        >
          {taught.pending ? "Saving" : status === "taught" ? "Mark as planned" : "Mark as taught"}
        </Button>
        {status === "taught" ? null : (
          <Button variant="outline" onClick={() => setMoving(true)}>
            Move to another day
          </Button>
        )}
      </div>
      <FormDialog open={moving} onClose={() => setMoving(false)} title="Move this lesson" description="Only this campus's plan changes.">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            moved.run({ id: lessonId, date: String(form.get("date")), shiftLater: form.get("shiftLater") === "yes" });
          }}
        >
          <TextField label="New date" name="date" type="date" defaultValue={date} required />
          <fieldset>
            <legend className="mb-1 text-sm font-medium">What about later lessons in this series?</legend>
            {[
              { value: "no", label: "Leave them where they are" },
              { value: "yes", label: "Move them by the same number of days" },
            ].map((option) => (
              <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input type="radio" name="shiftLater" value={option.value} required className="size-5 accent-primary" />
                {option.label}
              </label>
            ))}
          </fieldset>
          <FormError message={moved.error} />
          <Button type="submit" disabled={moved.pending}>
            {moved.pending ? "Moving" : "Move lesson"}
          </Button>
        </form>
      </FormDialog>
    </div>
  );
}
