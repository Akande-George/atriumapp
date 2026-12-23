import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyState } from "@/components/molecules/EmptyState";
import { LessonRow } from "@/components/molecules/LessonRow";
import { PageSection } from "@/components/molecules/PageSection";
import { BirthdayList } from "@/components/organisms/BirthdayList";
import { StaffNotices } from "@/components/organisms/StaffNotices";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { markAnnouncementReadAction } from "@/features/announcements/actions";
import { requirePage } from "@/features/session";
import { addDays, formatDate, mondayOf, todayIn } from "@/lib/dates";
import { birthdayMessage } from "@/lib/labels";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const actor = await requirePage("staffArea.view");
  const campuses = await data.campuses.list(actor);
  const current = campuses.find((campus) => campus.id === actor.campusId);

  if (!current) {
    return (
      <ListPageTemplate title="All campuses" description="Choose a campus in the menu to work in it.">
        <ul className="divide-y rounded-xl border">
          {campuses.map((campus) => (
            <li key={campus.id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-2">
              <span className="font-medium">{campus.name}</span>
              <StatusDot
                tone={!campus.active ? "neutral" : campus.setupComplete ? "success" : "warning"}
                label={!campus.active ? "Turned off" : campus.setupComplete ? "Ready" : "Needs block setup"}
              />
            </li>
          ))}
        </ul>
      </ListPageTemplate>
    );
  }

  if (!current.setupComplete) {
    return (
      <ListPageTemplate title={current.name}>
        <EmptyState
          title="This campus is not set up yet"
          description="Put each class in a block before anyone can use this campus."
          action={
            can(actor, "setup.manage") ? (
              <Button asChild>
                <Link href="/setup">Set up blocks</Link>
              </Button>
            ) : undefined
          }
        />
      </ListPageTemplate>
    );
  }

  const today = todayIn(current.timezone);
  const sunday = addDays(mondayOf(today), 6);
  const seesLessons = can(actor, "lessons.view");
  const [notices, birthdays, lessons] = await Promise.all([
    data.announcements.forMe(actor),
    data.birthdays.list(actor, today, addDays(today, 7)),
    seesLessons ? data.lessons.list(actor, sunday, sunday) : [],
  ]);
  return (
    <ListPageTemplate title={current.name} description={formatDate(today, "long")}>
      {seesLessons ? (
        <PageSection title="This Sunday" description={formatDate(sunday, "day")}>
          {lessons.length === 0 ? (
            <p className="text-muted-foreground">No lesson is planned for this Sunday.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <LessonRow lesson={lesson} showSeries />
                </li>
              ))}
            </ul>
          )}
        </PageSection>
      ) : null}
      <PageSection title="Announcements">
        <StaffNotices items={notices} markRead={markAnnouncementReadAction} />
      </PageSection>
      <PageSection
        title="Birthdays"
        description="Today and the next 7 days"
        action={
          <Button asChild variant="outline">
            <Link href="/birthdays">All birthdays</Link>
          </Button>
        }
      >
        <BirthdayList items={birthdays} today={today} message={birthdayMessage(current.logoText)} emptyText="No birthdays in the next 7 days." />
      </PageSection>
    </ListPageTemplate>
  );
}
