import { TextField } from "@/components/molecules/TextField";

type PickupCodeFieldProps = { value: string; onValueChange: (code: string) => void; className?: string };

export const isWholeCode = (code: string) => /^\d{4}$/.test(code);

/** Digits only, so a space typed by mistake does no harm. */
export function PickupCodeField({ value, onValueChange, className }: PickupCodeFieldProps) {
  return (
    <TextField
      label="Pickup code"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      onChange={(event) => onValueChange(event.target.value.replace(/\D/g, "").slice(0, 4))}
      className={className}
    />
  );
}
