"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ChildAttendanceStatus } from "@/types";

type AttendanceMenuProps = {
  childName: string;
  status: ChildAttendanceStatus | null;
  disabled?: boolean;
  onChange: (status: ChildAttendanceStatus | null) => void;
};

/** The less common marks. Present has its own button, so it stays one tap. */
export function AttendanceMenu({ childName, status, disabled, onChange }: AttendanceMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" disabled={disabled} aria-label={`Other marks for ${childName}`}>
          <EllipsisVerticalIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {status !== "absent" ? (
          <DropdownMenuItem className="min-h-11" onSelect={() => onChange("absent")}>
            Mark absent
          </DropdownMenuItem>
        ) : null}
        {status !== "excused" ? (
          <DropdownMenuItem className="min-h-11" onSelect={() => onChange("excused")}>
            Mark excused
          </DropdownMenuItem>
        ) : null}
        {status !== null ? (
          <DropdownMenuItem className="min-h-11" onSelect={() => onChange(null)}>
            Clear mark
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
