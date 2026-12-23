"use client";

import { useState } from "react";

const KEY = "atrium-phone";

/** Storage can be turned off in a browser. Then the number is typed each time. */
function quietly<Result>(run: () => Result): Result | null {
  try {
    return run();
  } catch {
    return null;
  }
}

export const forgetPhoneNumber = () => quietly(() => localStorage.removeItem(KEY));

/** Keeps a parent's number on their own phone, and never on a shared kiosk. Use only in parts shown after a tap. */
export function useSavedPhone(ownPhone: boolean) {
  const [phone, setPhone] = useState(() => (ownPhone && typeof window !== "undefined" ? (quietly(() => localStorage.getItem(KEY)) ?? "") : ""));
  const remember = () => {
    if (ownPhone) quietly(() => localStorage.setItem(KEY, phone));
  };
  return { phone, setPhone, remember };
}
