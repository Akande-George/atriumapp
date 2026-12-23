"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { Button } from "@/components/ui/button";
import { overallTextsSchema, type OverallTextValues } from "@/features/reports/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { REPORT_REMINDER } from "@/lib/report-text";

type Input = { id: string; texts: OverallTextValues };
type OverallReportFormProps = {
  reportId: string;
  initial: OverallTextValues;
  /** What the campuses have written so far. */
  suggested: Omit<OverallTextValues, "openingNote">;
  save: ServerAction<Input>;
  finish: ServerAction<Input>;
};

export function OverallReportForm({ reportId, initial, suggested, save, finish }: OverallReportFormProps) {
  const [confirming, setConfirming] = useState<OverallTextValues | null>(null);
  const saving = useAction(save, { success: "Draft saved" });
  const finishing = useAction(finish, { success: "Report finished", onSuccess: () => setConfirming(null) });
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(overallTextsSchema, undefined, { raw: true }), defaultValues: initial });

  function fillAgain() {
    for (const key of ["highlights", "challenges", "needs"] as const) setValue(key, suggested[key], { shouldDirty: true });
  }
  return (
    <form noValidate onSubmit={handleSubmit((texts) => saving.run({ id: reportId, texts }))} className="grid max-w-2xl grid-cols-1 gap-6">
      <p className="rounded-lg border border-primary p-4 text-sm font-medium">{REPORT_REMINDER}</p>
      <TextAreaField label="Opening note" rows={4} error={errors.openingNote?.message} {...register("openingNote")} />
      <TextAreaField label="Main highlights" rows={5} error={errors.highlights?.message} {...register("highlights")} />
      <TextAreaField label="Main challenges" rows={5} error={errors.challenges?.message} {...register("challenges")} />
      <TextAreaField label="Main needs" rows={5} error={errors.needs?.message} {...register("needs")} />
      <div className="grid gap-2">
        <Button type="button" variant="outline" className="w-fit" onClick={fillAgain}>
          Fill from campus reports
        </Button>
        <p className="text-sm text-muted-foreground">This replaces the last three boxes with what the campuses wrote.</p>
      </div>
      <FormError message={saving.error} />
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" onClick={() => void handleSubmit(setConfirming)()}>
          Finish report
        </Button>
        <Button type="submit" size="lg" variant="outline" disabled={saving.pending}>
          {saving.pending ? "Saving" : "Save draft"}
        </Button>
      </div>
      <FormDialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title="Finish this report?"
        description="This keeps a fixed copy. Campuses that have not submitted are listed as not submitted. You can correct it later as a new version."
      >
        <FormError message={finishing.error} />
        <Button type="button" disabled={finishing.pending} onClick={() => confirming && finishing.run({ id: reportId, texts: confirming })}>
          {finishing.pending ? "Finishing" : "Yes, finish it"}
        </Button>
      </FormDialog>
    </form>
  );
}
