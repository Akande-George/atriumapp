"use client";

import { useState } from "react";

/** The most records any list shows at one time. */
export const PAGE_SIZE = 20;

/** Splits a list into pages. It goes back to the first page when `resetKey` changes, for example after a new search. */
export function usePages<Item>(items: Item[], resetKey = "") {
  const [chosen, setChosen] = useState({ page: 1, resetKey });
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  // The list can get shorter while someone is on the last page.
  const page = chosen.resetKey === resetKey ? Math.min(chosen.page, pageCount) : 1;
  const start = (page - 1) * PAGE_SIZE;
  return {
    shown: items.slice(start, start + PAGE_SIZE),
    pager: { page, pageCount, onPageChange: (next: number) => setChosen({ page: next, resetKey }) },
  };
}
