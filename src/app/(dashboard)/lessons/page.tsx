import type { Metadata } from "next";
import Link from "next/link";
import { LessonRow } from "@/components/molecules/LessonRow";
import { PagedItems } from "@/components/molecules/PagedItems";
import { LessonCalendar } from "@/components/organisms/LessonCalendar";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { requirePage } from "@/features/session";
import { addDays, MONTH_NAMES, monthRange, todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Lessons" };

export default async function LessonsPage({ searchParams }: PageProps<"/lessons">) {
  const actor = await requirePage("lessons.view");
  const [{ month, view }, campus] = await Promise.all([searchParams, actor.campusId ? data.campuses.get(actor, actor.campusId) : null]);
  const today = todayIn(campus?.timezone ?? "Africa/Lagos");
  const shown = typeof month === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) ? month : today.slice(0, 7);
  const [year, number] = shown.split("-").map(Number);
  const [from, to] = monthRange(year, number);
  const isCalendar = view === "calendar";
  const lessons = await data.lessons.list(actor, from, to);
  const link = (to: { month?: string; view?: "list" | "calendar" }) =>
    `/lessons?month=${to.month ?? shown}&view=${to.view ?? (isCalendar ? "calendar" : "list")}`;

  return (
    <ListPageTemplate
      title="Lessons"
      action={
        <Button asChild variant="outline">
          <Link href="/series">Sermon series</Link>
        </Button>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Month" className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href={link({ month: addDays(from, -1).slice(0, 7) })}>Previous</Link>
          </Button>
          <h2 className="min-w-36 text-center font-semibold">
            {MONTH_NAMES[number - 1]} {year}
          </h2>
          <Button asChild variant="outline">
            <Link href={link({ month: addDays(to, 1).slice(0, 7) })}>Next</Link>
          </Button>
        </nav>
        <nav aria-label="View" className="flex gap-2">
          <Button asChild variant={isCalendar ? "ghost" : "secondary"}>
            <Link href={link({ view: "list" })} aria-current={isCalendar ? undefined : "page"}>
              List
            </Link>
          </Button>
          <Button asChild variant={isCalendar ? "secondary" : "ghost"}>
            <Link href={link({ view: "calendar" })} aria-current={isCalendar ? "page" : undefined}>
              Calendar
            </Link>
          </Button>
        </nav>
      </div>
      {isCalendar ? (
        <LessonCalendar from={from} to={to} today={today} lessons={lessons} />
      ) : lessons.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">No lessons are planned for this month.</p>
      ) : (
        <PagedItems key={from} as="ol" className="divide-y rounded-xl border">
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              <LessonRow lesson={lesson} showSeries />
            </li>
          ))}
        </PagedItems>
      )}
    </ListPageTemplate>
  );
}
