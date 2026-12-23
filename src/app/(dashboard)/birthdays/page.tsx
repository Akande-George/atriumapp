import type { Metadata } from "next";
import Link from "next/link";
import { BirthdayList } from "@/components/organisms/BirthdayList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requireCampusPage } from "@/features/session";
import { addDays, mondayOf, MONTH_NAMES, monthRange, todayIn } from "@/lib/dates";
import { birthdayMessage } from "@/lib/labels";

export const metadata: Metadata = { title: "Birthdays" };

/** "today", "week" (Monday to Sunday), or a month from 1 to 12. */
export default async function BirthdaysPage({ searchParams }: PageProps<"/birthdays">) {
  const actor = await requireCampusPage("staffArea.view");
  const [{ show }, campus] = await Promise.all([searchParams, data.campuses.get(actor, actor.campusId)]);
  const today = todayIn(campus.timezone);
  const thisMonth = Number(today.slice(5, 7));
  const asked = Number(show);
  const month = Number.isInteger(asked) && asked >= 1 && asked <= 12 ? asked : null;
  const monday = mondayOf(today);
  const [from, to] =
    show === "today" ? [today, today] : month ? monthRange(Number(today.slice(0, 4)), month) : [monday, addDays(monday, 6)];
  const birthdays = await data.birthdays.list(actor, from, to);

  const tabs = [
    { href: "/birthdays?show=today", label: "Today", current: show === "today" },
    { href: "/birthdays", label: "This week", current: show !== "today" && !month },
    { href: `/birthdays?show=${thisMonth}`, label: "This month", current: month === thisMonth },
  ];
  return (
    <ListPageTemplate title="Birthdays" description="Children and workers in this campus.">
      <nav aria-label="Dates" className="grid gap-3">
        <ul className="flex flex-wrap gap-2">
          {tabs.map(({ href, label, current }) => (
            <li key={href}>
              <Button asChild variant={current ? "default" : "outline"}>
                <Link href={href} aria-current={current ? "page" : undefined}>
                  {label}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
        <ul className="flex flex-wrap gap-1">
          {MONTH_NAMES.map((name, index) => (
            <li key={name}>
              <Button asChild variant={month === index + 1 ? "secondary" : "ghost"} className="px-3">
                <Link href={`/birthdays?show=${index + 1}`} aria-label={name} aria-current={month === index + 1 ? "page" : undefined}>
                  {name.slice(0, 3)}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </nav>
      <BirthdayList key={String(show)} items={birthdays} today={today} message={birthdayMessage(campus.logoText)} emptyText="No birthdays on these dates." />
    </ListPageTemplate>
  );
}
