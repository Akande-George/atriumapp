"use client";

import { Children, type ReactNode } from "react";
import { Pager } from "@/components/molecules/Pager";
import { usePages } from "@/hooks/use-pages";
import { cn } from "@/lib/utils";

type PagedItemsProps = {
  as?: "ul" | "ol" | "div";
  className?: string;
  /** One element for each record. Give the list a new `key` when it shows something else, so it starts at page 1. */
  children: ReactNode;
};

/** Any list of records, 20 at a time. */
export function PagedItems({ as: List = "ul", className, children }: PagedItemsProps) {
  const { shown, pager } = usePages(Children.toArray(children));
  return (
    <div className="grid grid-cols-1 gap-4">
      <List key={pager.page} className={cn(pager.pageCount > 1 && "page-enter", className)}>{shown}</List>
      <Pager {...pager} />
    </div>
  );
}
