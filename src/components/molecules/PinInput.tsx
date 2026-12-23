"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PinInputProps = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Hide digits for a PIN. Show them for a pickup code. */
  masked?: boolean;
  length?: number;
  className?: string;
};

export function PinInput({
  label,
  value,
  onValueChange,
  masked = true,
  length = 4,
  className,
}: PinInputProps) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-lg font-medium">
        {label}
      </label>
      <Input
        id={id}
        type={masked ? "password" : "text"}
        inputMode="numeric"
        autoComplete="off"
        maxLength={length}
        value={value}
        onChange={(event) => onValueChange(event.target.value.replace(/\D/g, "").slice(0, length))}
        className="h-16 text-center text-3xl tracking-[0.5em] tabular-nums md:text-3xl"
      />
    </div>
  );
}
