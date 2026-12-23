"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { Button } from "@/components/ui/button";
import { classReportTextsSchema, type ClassReportValues } from "@/features/class-reports/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { CLASS_REPORT_FIELDS, CLASS_REPORT_REMINDER } from "@/lib/report-text";

type ClassReportFormProps = {
  serviceId: string;
  classId: string;
  initial: ClassReportValues;
  save: ServerAction<{ serviceId: string; classId: string; texts: ClassReportValues }>;
};

export function ClassReportForm({ serviceId, classId, initial, save }: ClassReportFormProps) {
  const { run, pending, error } = useAction(save, { success: "Report saved" });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(classReportTextsSchema, undefined, { raw: true }), defaultValues: initial });

  return (
    <form
      noValidate
      onSubmit={handleSubmit((texts) => run({ serviceId, classId, texts: texts as ClassReportValues }))}
      className="grid max-w-2xl grid-cols-1 gap-6"
    >
      <p className="rounded-lg border border-primary p-4 text-sm font-medium">{CLASS_REPORT_REMINDER}</p>
      {CLASS_REPORT_FIELDS.map(({ key, label }) => (
        <TextAreaField key={key} label={label} rows={3} error={errors[key]?.message} {...register(key)} />
      ))}
      <FormError message={error} />
      <Button type="submit" size="lg" className="w-fit" disabled={pending}>
        {pending ? "Saving" : "Save report"}
      </Button>
    </form>
  );
}
