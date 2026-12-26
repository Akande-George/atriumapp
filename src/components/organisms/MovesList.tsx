"use client";

import { useState } from "react";
import { AgeBadge } from "@/components/atoms/AgeBadge";
import { FormError } from "@/components/molecules/FormError";
import { Pager } from "@/components/molecules/Pager";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";

type MovesListProps = {
  moves: { childId: string; name: string; ageYears: number; fromClass: string; toClass: string | null }[];
  verb: "Move up" | "Graduate";
  confirm: ServerAction<{ childIds: string[] }, number>;
};

/** Nobody is ticked at first, so a child is never moved without someone choosing them. */
export function MovesList({ moves, verb, confirm }: MovesListProps) {
  const [chosen, setChosen] = useState<string[]>([]);
  const { run, pending, error } = useAction(confirm, { success: "Changes saved", onSuccess: () => setChosen([]) });
  const { shown, pager } = usePages(moves);
  const everyone = moves.map((move) => move.childId);

  return (
    <div className="grid grid-cols-1 gap-3">
      <ul className="divide-y rounded-xl border">
        {shown.map((move) => (
          <li key={move.childId}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={chosen.includes(move.childId)}
                onChange={(event) =>
                  setChosen((ids) => (event.target.checked ? [...ids, move.childId] : ids.filter((id) => id !== move.childId)))
                }
              />
              <span className="min-w-0">
                <span className="font-medium">{move.name}</span> <AgeBadge years={move.ageYears} />
                <span className="block text-sm text-muted-foreground">
                  {move.toClass ? `${move.fromClass} to ${move.toClass}` : `Leaving ${move.fromClass}`}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <Pager {...pager} />
      <FormError message={error} />
      <div className="flex flex-wrap gap-3">
        <Button disabled={chosen.length === 0} loading={pending} onClick={() => run({ childIds: chosen })}>
          {pending ? "Saving" : `${verb} ${chosen.length || ""}`.trim()}
        </Button>
        {moves.length > 1 ? (
          <Button variant="outline" onClick={() => setChosen(chosen.length === everyone.length ? [] : everyone)}>
            {chosen.length === everyone.length ? "Clear all" : pager.pageCount > 1 ? `Select all ${everyone.length}` : "Select all"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
