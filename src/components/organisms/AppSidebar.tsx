import type { ReactNode } from "react";
import { Logo } from "@/components/atoms/Logo";
import { NavLink } from "@/components/molecules/NavLink";
import type { NavItem } from "@/lib/navigation";

type AppSidebarProps = { items: NavItem[]; logoText: string; campus: ReactNode; account: ReactNode };

export function AppSidebar({ items, logoText, campus, account }: AppSidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r bg-sidebar p-4 lg:flex print:hidden">
      <Logo campusText={logoText} />
      {campus}
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        {items.map((item) => (
          <NavLink key={item.href} item={item} layout="row" />
        ))}
      </nav>
      {account}
    </aside>
  );
}
