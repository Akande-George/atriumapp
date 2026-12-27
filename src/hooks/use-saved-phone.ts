"use client";

import { useState, useSyncExternalStore } from "react";

const KEY = "atrium-phone";

/** Storage can be turned off in a browser. Then the number is typed each time. */
function quietly<Result>(run: () => Result): Result | null {
  try {
    return run();
  } catch {
    return null;
  }
}
const subscribe = () => () => {};
const read = () => quietly(() => localStorage.getItem(KEY)) ?? "";

/** Keeps a parent's number on their own phone. Never use it on a shared screen. */
export function useSavedPhone() {
  const saved = useSyncExternalStore(subscribe, read, () => "");
  const [typed, setPhone] = useState<string | null>(null);
  const phone = typed ?? saved;
  const remember = () => quietly(() => localStorage.setItem(KEY, phone));
  /** For a borrowed phone, or a number typed wrongly. */
  const forget = () => {
    quietly(() => localStorage.removeItem(KEY));
    setPhone("");
  };
  return { phone, setPhone, remember, forget };
}
