"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionResult, ServerAction } from "@/lib/action-result";
import type { ChildAttendanceStatus } from "@/types";

type Status = ChildAttendanceStatus | null;
type SaveState = "saving" | "saved" | "failed";
type Row = { childId: string; status: Status; signIn: "in" | "out" | null };
type Tap = { status: Status; state: SaveState; message?: string };

const REFRESH_MS = 20_000;
const NOT_SENT = "Not saved. Check the connection and try again.";

type Options<Data extends { rows: Row[] }> = {
  serviceId: string;
  initial: Data;
  live: boolean;
  mark: ServerAction<{ serviceId: string; childId: string; status: Status }>;
  load: ServerAction<{ id: string }, Data>;
};

/**
 * Keeps every tap on screen until the server has it. A failed tap stays marked as failed, and is sent
 * again when the connection comes back. Marks from other phones arrive in the background.
 */
export function useRegister<Data extends { rows: Row[] }>({ serviceId, initial, live, mark, load }: Options<Data>) {
  const [register, setRegister] = useState(initial);
  const [taps, setTaps] = useState<Record<string, Tap>>({});
  const latest = useRef(taps);

  const change = useCallback((next: (current: Record<string, Tap>) => Record<string, Tap>) => {
    latest.current = next(latest.current);
    setTaps(latest.current);
  }, []);

  const send = useCallback(
    async (childId: string, status: Status) => {
      const tap: Tap = { status, state: "saving" };
      change((current) => ({ ...current, [childId]: tap }));
      const result: ActionResult = await mark({ serviceId, childId, status }).catch(() => ({ ok: false, message: NOT_SENT }));
      // A newer tap on the same child has its own answer coming.
      if (latest.current[childId] !== tap) return;
      change((current) => ({
        ...current,
        [childId]: result.ok ? { status, state: "saved" } : { status, state: "failed", message: result.message },
      }));
    },
    [change, mark, serviceId],
  );

  const refresh = useCallback(async () => {
    const before = latest.current;
    if (Object.values(before).some((tap) => tap.state === "saving")) return;
    const result = await load({ id: serviceId }).catch(() => null);
    if (!result?.ok) return;
    setRegister(result.data);
    // The new copy includes everything saved before it was asked for. Later taps stay.
    change((current) => Object.fromEntries(Object.entries(current).filter(([id, tap]) => tap !== before[id] || tap.state === "failed")));
  }, [change, load, serviceId]);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void refresh(), REFRESH_MS);
    const resend = () => {
      for (const [childId, tap] of Object.entries(latest.current)) if (tap.state === "failed") void send(childId, tap.status);
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (Object.values(latest.current).some((tap) => tap.state !== "saved")) event.preventDefault();
    };
    window.addEventListener("online", resend);
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", resend);
      window.removeEventListener("beforeunload", warn);
    };
  }, [live, refresh, send]);

  const rows = register.rows.map((row) => {
    const tap = taps[row.childId];
    if (!tap) return row;
    const signIn = tap.status === "present" ? (row.signIn ?? "in") : null;
    return { ...row, status: tap.status, signIn };
  }) as Data["rows"];
  const unsaved = Object.values(taps).filter((tap) => tap.state === "failed").length;
  return { register, rows, taps, unsaved, send };
}
