import type { ReactNode } from "react";

type EmptyNoteProps = { text: string; action?: ReactNode };

/** Says that a card has nothing in it yet, with the next step for people who may take it. Fills the card, so neighbours line up. */
export function EmptyNote({ text, action }: EmptyNoteProps) {
  return (
    <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-4 rounded-xl bg-muted px-4 py-6 text-center">
      <p className="max-w-sm text-pretty text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}
