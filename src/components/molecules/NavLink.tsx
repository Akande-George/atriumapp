"use client";

import {
  BabyIcon,
  BookOpenIcon,
  Building2Icon,
  CakeIcon,
  ChartColumnIcon,
  CalendarCheckIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  HandHeartIcon,
  HouseIcon,
  LayoutGridIcon,
  ListOrderedIcon,
  LogInIcon,
  MegaphoneIcon,
  Settings2Icon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavIcon, NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, LucideIcon> = {
  home: HouseIcon,
  services: CalendarCheckIcon,
  schedule: ClipboardListIcon,
  signIn: LogInIcon,
  children: BabyIcon,
  workers: HandHeartIcon,
  mine: ClipboardCheckIcon,
  lessons: BookOpenIcon,
  birthdays: CakeIcon,
  announcements: MegaphoneIcon,
  reports: ChartColumnIcon,
  staff: UsersIcon,
  blocks: LayoutGridIcon,
  settings: Settings2Icon,
  campuses: Building2Icon,
  classes: ListOrderedIcon,
};

type NavLinkProps = { item: NavItem; layout: "row" | "stacked"; onNavigate?: () => void };

export function NavLink({ item, layout, onNavigate }: NavLinkProps) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = ICONS[item.icon];
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring",
        layout === "row" ? "gap-3 px-3 text-sm" : "min-w-0 flex-1 flex-col justify-center gap-0.5 py-1.5 text-xs",
        layout === "row"
          ? active
            ? "bg-accent font-medium text-accent-foreground"
            : "text-foreground/80 hover:bg-foreground/5 hover:text-foreground"
          : active
            ? "font-semibold text-brand-ink"
            : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <span className="max-w-full truncate">{item.label}</span>
    </Link>
  );
}
