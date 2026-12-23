import type { ComponentProps } from "react";
import { FieldError, FieldLegend, FieldSet } from "@/components/ui/field";
import type { SelectOption } from "./SelectField";

type CheckboxGroupFieldProps = Omit<ComponentProps<"input">, "type" | "value"> & {
  legend: string;
  options: SelectOption[];
  error?: string;
};

export function CheckboxGroupField({ legend, options, error, ...input }: CheckboxGroupFieldProps) {
  return (
    <FieldSet className="gap-1">
      <FieldLegend variant="label">{legend}</FieldLegend>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" value={option.value} className="size-5 shrink-0 accent-primary" {...input} />
            {option.label}
          </label>
        ))}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </FieldSet>
  );
}
