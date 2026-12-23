import type { ReactNode } from "react";
import { Logo } from "@/components/atoms/Logo";
import { NavLink } from "@/components/molecules/NavLink";
import type { NavItem } from "@/lib/navigation";

type AppSidebarProps = { items: NavItem[]; logoText: string; campus: ReactNode; account: ReactNode };

export function AppSidebar({ items, logoText, campus, account }: AppSidebarProps) {
  const settings = items.filter((item) => item.isSetting);
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-5 bg-sidebar p-4 pt-6 lg:flex print:hidden">
      <Logo campusText={logoText} />
      {campus}
      <nav aria-label="Main" className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1 py-1 [scrollbar-color:var(--input)_transparent] [scrollbar-width:thin]">
        {items
          .filter((item) => !item.isSetting)
          .map((item) => (
            <NavLink key={item.href} item={item} layout="row" />
          ))}
        {settings.length > 0 ? (
          <div className="mt-auto grid gap-1 pt-4">
            <p className="px-3 pb-1 text-sm text-muted-foreground">Settings</p>
            {settings.map((item) => (
              <NavLink key={item.href} item={item} layout="row" />
            ))}
          </div>
        ) : null}
      </nav>
      {account}
    </aside>
  );
}
