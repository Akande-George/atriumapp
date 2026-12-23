import { useId, type ComponentProps, type ReactNode } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type TextFieldProps = ComponentProps<typeof Input> & {
  label: string;
  description?: string;
  error?: string;
  /** Buttons that belong to the box. They line up with it, whatever is written underneath. */
  action?: ReactNode;
  /** One 44px button at the right end, inside the box. */
  inside?: ReactNode;
};

export function TextField({ label, description, error, action, inside, className, ...input }: TextFieldProps) {
  const id = useId();
  const describedBy = [description && `${id}-description`, error && `${id}-error`].filter(Boolean).join(" ");
  const field = (
    <Input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy || undefined}
      // Edge draws an eye of its own in password boxes.
      className={cn(inside && "pr-12 [&::-ms-reveal]:hidden", className)}
      {...input}
    />
  );
  const box = inside ? (
    <div className="relative">
      {field}
      <div className="absolute inset-y-0 right-0">{inside}</div>
    </div>
  ) : (
    field
  );
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {action ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-40">{box}</div>
          {action}
        </div>
      ) : (
        box
      )}
      {description ? <FieldDescription id={`${id}-description`}>{description}</FieldDescription> : null}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  );
}
