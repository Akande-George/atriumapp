import { can, type Permission } from "@/lib/permissions";
import type { Actor } from "@/types";

export type NavIcon = "home" | "services" | "schedule" | "signIn" | "children" | "workers" | "mine" | "lessons" | "birthdays" | "announcements" | "reports" | "staff" | "blocks" | "settings" | "campuses" | "classes";
export type NavItem = { href: string; label: string; icon: NavIcon; /** Set up once, so it sits apart at the bottom of the menu. */ isSetting?: boolean };

/** In order of use. The first four sit on the phone's bottom bar. */
const ITEMS: (NavItem & { permission: Permission })[] = [
  { href: "/dashboard", label: "Home", icon: "home", permission: "staffArea.view" },
  { href: "/services", label: "Services", icon: "services", permission: "services.view" },
  { href: "/sign-in", label: "Sign-in", icon: "signIn", permission: "signin.assist" },
  { href: "/children", label: "Children", icon: "children", permission: "children.view" },
  { href: "/schedule", label: "Schedule", icon: "schedule", permission: "staffArea.view" },
  { href: "/workers", label: "Workers", icon: "workers", permission: "workers.view" },
  { href: "/my-attendance", label: "My attendance", icon: "mine", permission: "attendance.own" },
  { href: "/lessons", label: "Lessons", icon: "lessons", permission: "lessons.view" },
  { href: "/birthdays", label: "Birthdays", icon: "birthdays", permission: "staffArea.view" },
  { href: "/announcements", label: "Announcements", icon: "announcements", permission: "announcements.manage" },
  { href: "/reports", label: "Reports", icon: "reports", permission: "reports.view" },
  { href: "/staff", label: "Atrium Leaders", icon: "staff", permission: "staff.manage", isSetting: true },
  { href: "/setup", label: "Blocks", icon: "blocks", permission: "setup.manage", isSetting: true },
  { href: "/settings", label: "Settings", icon: "settings", permission: "setup.manage", isSetting: true },
  { href: "/campuses", label: "Campuses", icon: "campuses", permission: "campuses.manage", isSetting: true },
  { href: "/classes", label: "Class list", icon: "classes", permission: "classes.manage", isSetting: true },
];

export function navigationFor(actor: Pick<Actor, "role">): NavItem[] {
  return ITEMS.filter((item) => can(actor, item.permission)).map(({ href, label, icon, isSetting }) => ({ href, label, icon, isSetting }));
}
