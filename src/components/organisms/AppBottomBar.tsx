"use client";

import { MenuIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { NavLink } from "@/components/molecules/NavLink";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { NavItem } from "@/lib/navigation";

type AppBottomBarProps = { items: NavItem[]; campus: ReactNode; account: ReactNode };

export function AppBottomBar({ items, campus, account }: AppBottomBarProps) {
  const [open, setOpen] = useState(false);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background px-2 pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      {items.slice(0, 4).map((item) => (
        <NavLink key={item.href} item={item} layout="stacked" />
      ))}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring">
          <MenuIcon aria-hidden className="size-5" />
          More
        </SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto p-4">
          <SheetHeader className="p-0">
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">Other pages and your account</SheetDescription>
          </SheetHeader>
          {campus}
          <div className="grid gap-1">
            {items.slice(4).map((item) => (
              <NavLink key={item.href} item={item} layout="row" onNavigate={() => setOpen(false)} />
            ))}
          </div>
          {account}
        </SheetContent>
      </Sheet>
    </nav>
  );
}
