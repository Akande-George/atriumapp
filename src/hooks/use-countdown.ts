"use client";

import { useEffect, useRef } from "react";

/** Runs once after this many seconds without a touch or key press. Used to clear a kiosk when a parent walks away. */
export function useIdleReset(seconds: number, onIdle: () => void, restartOnTouch: boolean): void {
  const latest = useRef(onIdle);
  useEffect(() => {
    latest.current = onIdle;
  });
  useEffect(() => {
    let timer = setTimeout(() => latest.current(), seconds * 1000);
    if (!restartOnTouch) return () => clearTimeout(timer);
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), seconds * 1000);
    };
    window.addEventListener("pointerdown", restart);
    window.addEventListener("keydown", restart);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", restart);
      window.removeEventListener("keydown", restart);
    };
  }, [seconds, restartOnTouch]);
}
