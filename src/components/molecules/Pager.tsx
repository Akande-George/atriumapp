"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";

type PagerProps = { page: number; pageCount: number; onPageChange: (page: number) => void };

/** Room for the bar at the top of the screen. */
const TOP_SPACE = 80;

/** Pages count from 1. Shows nothing when everything fits on one page. Put it in the same box as its list. */
export function Pager({ page, pageCount, onPageChange }: PagerProps) {
  const nav = useRef<HTMLElement>(null);
  if (pageCount <= 1) return null;

  function go(next: number) {
    onPageChange(next);
    // The buttons are under the list, so the new page would start out of sight.
    requestAnimationFrame(() => {
      const top = nav.current?.parentElement?.getBoundingClientRect().top ?? 0;
      if (top < 0) window.scrollBy({ top: top - TOP_SPACE });
    });
  }

  return (
    <nav ref={nav} aria-label="Pages" className="flex items-center justify-between gap-4 print:hidden">
      <Button variant="outline" disabled={page <= 1} onClick={() => go(page - 1)}>
        Previous
      </Button>
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
        Page {page} of {pageCount}
      </p>
      <Button variant="outline" disabled={page >= pageCount} onClick={() => go(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
