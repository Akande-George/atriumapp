"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";

type SaveState = "saving" | "saved" | "failed";
type Tap<Value> = { value: Value; state: SaveState; message?: string };

const REFRESH_MS = 20_000;
const NOT_SENT = "Not saved. Check the connection and try again.";

type Options<Data extends { rows: unknown[] }, Value> = {
  initial: Data;
  live: boolean;
  idOf: (row: Data["rows"][number]) => string;
  /** Shows a tap on its row before the server answers. */
  apply: (row: Data["rows"][number], value: Value) => Data["rows"][number];
  /** May return what was saved, when the server filled something in. */
  mark: (id: string, value: Value) => Promise<ActionResult<Value | void>>;
  load: () => Promise<ActionResult<Data>>;
};

/**
 * Keeps every tap on screen until the server has it. A failed tap stays marked as failed, and is sent
 * again when the connection comes back. Marks from other phones arrive in the background.
 */
export function useRegister<Data extends { rows: unknown[] }, Value>({ initial, live, idOf, apply, mark, load }: Options<Data, Value>) {
  const [register, setRegister] = useState(initial);
  const [taps, setTaps] = useState<Record<string, Tap<Value>>>({});
  const latest = useRef(taps);
  const actions = useRef({ mark, load });
  useEffect(() => {
    actions.current = { mark, load };
  });

  const change = useCallback((next: (current: Record<string, Tap<Value>>) => Record<string, Tap<Value>>) => {
    latest.current = next(latest.current);
    setTaps(latest.current);
  }, []);

  const send = useCallback(
    async (id: string, value: Value) => {
      const tap: Tap<Value> = { value, state: "saving" };
      change((current) => ({ ...current, [id]: tap }));
      const result = await actions.current.mark(id, value).catch((): ActionResult<Value | void> => ({ ok: false, message: NOT_SENT }));
      // A newer tap on the same person has its own answer coming.
      if (latest.current[id] !== tap) return;
      change((current) => ({
        ...current,
        [id]: result.ok
          ? { value: result.data === undefined ? value : (result.data as Value), state: "saved" }
          : { value, state: "failed", message: result.message },
      }));
    },
    [change],
  );

  const refresh = useCallback(async () => {
    const before = latest.current;
    if (Object.values(before).some((tap) => tap.state === "saving")) return;
    const result = await actions.current.load().catch(() => null);
    if (!result?.ok) return;
    setRegister(result.data);
    // The new copy includes everything saved before it was asked for. Later taps stay.
    change((current) => Object.fromEntries(Object.entries(current).filter(([id, tap]) => tap !== before[id] || tap.state === "failed")));
  }, [change]);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void refresh(), REFRESH_MS);
    const resend = () => {
      for (const [id, tap] of Object.entries(latest.current)) if (tap.state === "failed") void send(id, tap.value);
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

  const rows = (register.rows as Data["rows"][number][]).map((row) => {
    const tap = taps[idOf(row)];
    return tap ? apply(row, tap.value) : row;
  }) as Data["rows"];
  const unsaved = Object.values(taps).filter((tap) => tap.state === "failed").length;
  return { register, rows, taps, unsaved, send };
}
