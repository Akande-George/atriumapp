"use client";

import { CheckIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type SaveState = "idle" | "saving" | "saved" | "failed";

type AttendanceToggleProps = {
  personName: string;
  present: boolean;
  saveState: SaveState;
  disabled?: boolean;
  onMarkPresent: () => void;
  onUndo: () => void;
  onRetry: () => void;
};

export function AttendanceToggle({
  personName,
  present,
  saveState,
  disabled,
  onMarkPresent,
  onUndo,
  onRetry,
}: AttendanceToggleProps) {
  return (
    <div className="flex shrink-0 flex-col-reverse items-center gap-x-2 sm:flex-row">
      <span role="status" className="text-xs text-muted-foreground">
        {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : null}
      </span>
      {saveState === "failed" ? (
        <Button variant="destructive" onClick={onRetry} aria-label={`Not saved. Try again for ${personName}`}>
          <RotateCcwIcon aria-hidden />
          Try again
        </Button>
      ) : present ? (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={onUndo}
          aria-label={`${personName} is present. Undo`}
        >
          {saveState === "saving" ? <Spinner aria-hidden /> : <CheckIcon aria-hidden className="pop text-success" />}
          Undo
        </Button>
      ) : (
        <Button disabled={disabled} onClick={onMarkPresent} aria-label={`Mark ${personName} present`}>
          Present
        </Button>
      )}
    </div>
  );
}
