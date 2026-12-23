"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type AttendanceMenuProps<Status extends string> = {
  personName: string;
  status: Status | null;
  options: readonly { value: Status; label: string }[];
  disabled?: boolean;
  onChange: (status: Status | null) => void;
};

/** The less common marks. Present has its own button, so it stays one tap. */
export function AttendanceMenu<Status extends string>({ personName, status, options, disabled, onChange }: AttendanceMenuProps<Status>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" disabled={disabled} aria-label={`Other marks for ${personName}`}>
          <EllipsisVerticalIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {options
          .filter((option) => option.value !== status)
          .map((option) => (
            <DropdownMenuItem key={option.value} className="min-h-11" onSelect={() => onChange(option.value)}>
              {option.label}
            </DropdownMenuItem>
          ))}
        {status !== null ? (
          <DropdownMenuItem className="min-h-11" onSelect={() => onChange(null)}>
            Clear mark
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
