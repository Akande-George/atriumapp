import { can, type Permission } from "@/lib/permissions";
import type { Actor } from "@/types";

export type NavIcon = "home" | "services" | "signIn" | "children" | "workers" | "mine" | "lessons" | "birthdays" | "announcements" | "reports" | "staff" | "blocks" | "settings" | "campuses" | "classes";
export type NavItem = { href: string; label: string; icon: NavIcon };

/** In order of use. The first four sit on the phone's bottom bar. */
const ITEMS: (NavItem & { permission: Permission })[] = [
  { href: "/dashboard", label: "Home", icon: "home", permission: "staffArea.view" },
  { href: "/services", label: "Services", icon: "services", permission: "services.view" },
  { href: "/sign-in", label: "Sign-in", icon: "signIn", permission: "signin.assist" },
  { href: "/children", label: "Children", icon: "children", permission: "children.view" },
  { href: "/workers", label: "Workers", icon: "workers", permission: "workers.manage" },
  { href: "/my-attendance", label: "My attendance", icon: "mine", permission: "attendance.own" },
  { href: "/lessons", label: "Lessons", icon: "lessons", permission: "lessons.view" },
  { href: "/birthdays", label: "Birthdays", icon: "birthdays", permission: "staffArea.view" },
  { href: "/announcements", label: "Announcements", icon: "announcements", permission: "announcements.manage" },
  { href: "/reports", label: "Reports", icon: "reports", permission: "reports.view" },
  { href: "/staff", label: "Staff", icon: "staff", permission: "staff.manage" },
  { href: "/setup", label: "Blocks", icon: "blocks", permission: "setup.manage" },
  { href: "/settings", label: "Settings", icon: "settings", permission: "setup.manage" },
  { href: "/campuses", label: "Campuses", icon: "campuses", permission: "campuses.manage" },
  { href: "/classes", label: "Class list", icon: "classes", permission: "classes.manage" },
];

export function navigationFor(actor: Pick<Actor, "role">): NavItem[] {
  return ITEMS.filter((item) => can(actor, item.permission)).map(({ href, label, icon }) => ({ href, label, icon }));
}
