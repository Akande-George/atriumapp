import { BookOpenIcon, Building2Icon, CakeIcon, CalendarCheckIcon, ChartColumnIcon, ClipboardListIcon, MegaphoneIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { EmptyNote } from "@/components/molecules/EmptyNote";
import { EmptyState } from "@/components/molecules/EmptyState";
import { LessonRow } from "@/components/molecules/LessonRow";
import { SectionCard } from "@/components/molecules/SectionCard";
import { StatCard } from "@/components/molecules/StatCard";
import { BirthdayList } from "@/components/organisms/BirthdayList";
import { CampusCards } from "@/components/organisms/CampusCards";
import { CampusTotalCards } from "@/components/organisms/CampusTotalCards";
import { StaffNotices } from "@/components/organisms/StaffNotices";
import { TrendChart } from "@/components/organisms/TrendChart";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { markAnnouncementReadAction } from "@/features/announcements/actions";
import { selectCampusAction } from "@/features/auth/actions";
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
    const churchToday = todayIn("Africa/Lagos");
    const totals = await data.reports.campusTotals(actor, { from: addDays(churchToday, -6), to: churchToday });
    const isSetUp = new Map(campuses.map((campus) => [campus.id, campus.setupComplete]));
    return (
      <ListPageTemplate
        title="All campuses"
        description={`Closed services in the last 7 days, to ${formatDate(churchToday)}`}
        action={
          <Button asChild variant="outline">
            <Link href="/reports/overall">Overall report</Link>
          </Button>
        }
      >
        <CampusTotalCards campuses={totals} />
        <SectionCard
          title="Campuses"
          icon={Building2Icon}
          description="Choose one to work in it"
          action={
            <Button asChild variant="outline">
              <Link href="/reports">Compare campuses</Link>
            </Button>
          }
        >
          <CampusCards campuses={totals.map((campus) => ({ ...campus, isSetUp: isSetUp.get(campus.campusId) ?? false }))} selectCampus={selectCampusAction} />
        </SectionCard>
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
  const [notices, birthdays, lessons, numbers, duties] = await Promise.all([
    data.announcements.forMe(actor),
    data.birthdays.list(actor, today, addDays(today, 7)),
    data.lessons.list(actor, sunday, sunday),
    data.reports.dashboard(actor),
    can(actor, "attendance.own") ? data.schedules.mine(actor) : undefined,
  ]);
  return (
    <ListPageTemplate title={current.name} description={formatDate(today, "long")}>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-5">
        {duties === undefined ? null : (
          <SectionCard title="Your duties" icon={ClipboardListIcon} isWide>
            {duties === null ? (
              <EmptyNote text="Your account is not linked to a worker record yet. Ask a campus admin to link it." />
            ) : duties.length === 0 ? (
              <EmptyNote text="You are not on a schedule yet. When the HOD or an admin adds you, it shows here." />
            ) : (
              <ul className="divide-y overflow-hidden rounded-xl border">
                {duties.map((duty) => (
                  <li key={duty.serviceId}>
                    <Link
                      href={`/schedule/${duty.serviceId}`}
                      className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium break-words">{duty.place}</span>
                        <span className="block text-sm text-muted-foreground">
                          {duty.serviceName}, {formatDate(duty.date, "day")}, {duty.startTime}
                          {duty.arrivalTime ? `. Resumption time ${duty.arrivalTime}` : ""}
                        </span>
                      </span>
                      {duty.isToday ? <StatusDot tone="success" label="Today" /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        )}
        <SectionCard title="Today" icon={CalendarCheckIcon} isWide>
          {numbers.today.length === 0 ? (
            <EmptyNote
              text="No service has been opened today."
              action={
                can(actor, "services.manage") ? (
                  <Button asChild>
                    <Link href="/services">Go to services</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : null}
          {numbers.today.map((service) => (
            <div key={service.id} className="grid gap-2">
              <h3 className="font-medium">
                <Link href={`/services/${service.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  {service.name}, {service.startTime}
                </Link>
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard label="Present" value={service.counts.present} />
                <StatCard label="Still signed in" value={service.signedIn} />
                <StatCard label="First-timers" value={service.counts.firstTimers} />
                <StatCard label="Absent" value={service.counts.absent} note={service.status === "open" ? "Filled in when it closes" : undefined} />
              </div>
            </div>
          ))}
        </SectionCard>
        <SectionCard title="This Sunday" icon={BookOpenIcon} description={formatDate(sunday, "day")}>
          {lessons.length === 0 ? (
            <EmptyNote
              text="No lesson is planned for this Sunday."
              action={
                can(actor, "series.manage") ? (
                  <Button asChild variant="outline">
                    <Link href="/series">Plan a lesson</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <LessonRow lesson={lesson} showSeries showDate={false} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Announcements" icon={MegaphoneIcon}>
          {notices.length === 0 ? (
            <EmptyNote
              text="No announcements right now."
              action={
                can(actor, "announcements.manage") ? (
                  <Button asChild variant="outline">
                    <Link href="/announcements/new">Write an announcement</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <StaffNotices items={notices} markRead={markAnnouncementReadAction} />
          )}
        </SectionCard>
        <SectionCard
          title="Birthdays"
          icon={CakeIcon}
          description="Today and the next 7 days"
          action={
            <Button asChild variant="outline">
              <Link href="/birthdays">All birthdays</Link>
            </Button>
          }
        >
          {birthdays.length === 0 ? (
            <EmptyNote text="No birthdays in the next 7 days." />
          ) : (
            <BirthdayList items={birthdays} today={today} message={birthdayMessage(current.logoText)} emptyText="No birthdays in the next 7 days." />
          )}
        </SectionCard>
        <SectionCard title="Children present" icon={ChartColumnIcon} description="The last 8 closed services">
          {numbers.trend.length === 0 ? <EmptyNote text="Numbers appear here after the first service closes." /> : <TrendChart services={numbers.trend} />}
        </SectionCard>
      </div>
    </ListPageTemplate>
  );
}
