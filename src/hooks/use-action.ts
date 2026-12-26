"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { ServerAction } from "@/lib/action-result";

type Options<Data> = { success?: string; onSuccess?: (data: Data) => void };

/** Runs a server action, shows what happened and keeps the error on screen until the next try. */
export function useAction<Input, Data>(action: ServerAction<Input, Data>, { success, onSuccess }: Options<Data> = {}) {
  const [pending, startTransition] = useTransition();
  const [latest, setLatest] = useState<Input | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(input: Input) {
    setLatest(input);
    startTransition(async () => {
      setError(null);
      const result = await action(input).catch((problem: unknown) => {
        // A redirect also arrives as an error, and Next.js needs to handle it.
        unstable_rethrow(problem);
        return { ok: false as const, message: "Not saved. Check the connection and try again." };
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (success) toast.success(success);
      onSuccess?.(result.data);
    });
  }

  /** `running` is what was sent, while waiting. It tells which of several buttons was pressed. */
  return { run, pending, running: pending ? latest : null, error };
}
