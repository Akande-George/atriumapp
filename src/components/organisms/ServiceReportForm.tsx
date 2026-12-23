"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { Button } from "@/components/ui/button";
import { reportTextsSchema, type ReportTextValues } from "@/features/reports/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { REPORT_REMINDER } from "@/lib/report-text";

type Input = { serviceId: string; texts: ReportTextValues };
type ServiceReportFormProps = {
  serviceId: string;
  initial: ReportTextValues;
  /** True when a submitted version already exists. */
  isCorrection: boolean;
  saveDraft: ServerAction<Input>;
  /** Left out for coordinators, who write the draft only. */
  submit?: ServerAction<Input>;
};

export function ServiceReportForm({ serviceId, initial, isCorrection, saveDraft, submit }: ServiceReportFormProps) {
  const [confirming, setConfirming] = useState<ReportTextValues | null>(null);
  const drafting = useAction(saveDraft, { success: "Draft saved" });
  const none = async () => ({ ok: false as const, message: "" });
  const submitting = useAction(submit ?? none, { success: "Report submitted" });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(reportTextsSchema, undefined, { raw: true }), defaultValues: initial });

  return (
    <form noValidate onSubmit={handleSubmit((texts) => drafting.run({ serviceId, texts }))} className="grid max-w-2xl grid-cols-1 gap-6">
      <p className="rounded-lg border border-primary p-4 text-sm font-medium">{REPORT_REMINDER}</p>
      <TextAreaField label="Highlights" rows={4} error={errors.highlights?.message} {...register("highlights")} />
      <TextAreaField label="Challenges" rows={4} error={errors.challenges?.message} {...register("challenges")} />
      <TextAreaField label="Needs" rows={4} error={errors.needs?.message} {...register("needs")} />
      <TextAreaField label="Other remarks" rows={4} error={errors.remarks?.message} {...register("remarks")} />
      <FormError message={drafting.error} />
      <div className="flex flex-wrap gap-3">
        {submit ? (
          <Button type="button" size="lg" onClick={() => void handleSubmit(setConfirming)()}>
            {isCorrection ? "Submit revised report" : "Submit report"}
          </Button>
        ) : null}
        <Button type="submit" size="lg" variant="outline" disabled={drafting.pending}>
          {drafting.pending ? "Saving" : "Save draft"}
        </Button>
      </div>
      {submit ? null : <p className="text-sm text-muted-foreground">A campus admin submits the report when it is ready.</p>}
      <FormDialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={isCorrection ? "Submit the revised report?" : "Submit this report?"}
        description={
          isCorrection
            ? "It is marked Revised with today's date. The version before it is kept."
            : "This keeps a fixed copy of the numbers and words. You can correct it later as a new version."
        }
      >
        <FormError message={submitting.error} />
        <Button type="button" disabled={submitting.pending} onClick={() => confirming && submitting.run({ serviceId, texts: confirming })}>
          {submitting.pending ? "Submitting" : "Yes, submit"}
        </Button>
      </FormDialog>
    </form>
  );
}
