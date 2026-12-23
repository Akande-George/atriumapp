"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { CountNumber } from "@/components/atoms/CountNumber";
import { StatusDot } from "@/components/atoms/StatusDot";
import { FormError } from "@/components/molecules/FormError";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type CampusCardsProps = {
  campuses: {
    campusId: string;
    name: string;
    isSetUp: boolean;
    services: number;
    attendance: number;
    firstTimers: number;
    workersServed: number;
    signedInNow: number;
  }[];
  selectCampus: ServerAction<{ campusId: string | null }>;
};

const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`;

/** One card for each campus. Pressing it opens that campus, as the menu does. */
export function CampusCards({ campuses, selectCampus }: CampusCardsProps) {
  const { run, pending, error } = useAction(selectCampus);
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-1 gap-3">
      <FormError message={error} />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {campuses.map((campus) => (
          <li key={campus.campusId}>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setChosen(campus.campusId);
                run({ campusId: campus.campusId });
              }}
              className="group flex size-full min-h-24 cursor-pointer flex-col justify-between gap-3 rounded-xl border bg-card p-4 text-left outline-none hover:border-primary hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring active:bg-accent disabled:cursor-default"
            >
              <span className="flex w-full items-start justify-between gap-2">
                <span className="min-w-0 font-semibold break-words">{campus.name}</span>
                {pending && chosen === campus.campusId ? (
                  <Spinner aria-hidden className="mt-0.5 size-5 shrink-0" />
                ) : (
                  <ChevronRightIcon
                    aria-hidden
                    className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5"
                  />
                )}
              </span>
              {campus.services > 0 ? (
                <span className="grid gap-1.5">
                  <span className="flex items-end gap-2">
                    <CountNumber value={campus.attendance} />
                    <span className="text-sm text-muted-foreground">attendance</span>
                  </span>
                  <span className="text-sm text-pretty text-muted-foreground">
                    {[
                      count(campus.services, "service", "services"),
                      count(campus.firstTimers, "first-timer", "first-timers"),
                      count(campus.workersServed, "worker", "workers"),
                    ].join(" · ")}
                  </span>
                </span>
              ) : null}
              {campus.signedInNow > 0 ? <StatusDot tone="success" label={`${campus.signedInNow} signed in now`} /> : null}
              {campus.isSetUp ? (
                campus.services === 0 && <span className="text-sm text-muted-foreground">No closed services</span>
              ) : (
                <StatusDot tone="warning" label="Not set up yet" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
