import type { Metadata } from "next";
import { connection } from "next/server";
import { ClassReportLinkHome } from "@/components/organisms/ClassReportLinkHome";
import { KioskTemplate } from "@/components/templates/KioskTemplate";
import { data } from "@/data";
import { linkFindWorkersAction, linkSubmitReportAction } from "@/features/class-reports/link-actions";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Class report", robots: { index: false } };

/** For workers without signing in. It shows counts only, never children's names or what a report says. */
export default async function ClassReportLinkPage({ params }: PageProps<"/class-report/[token]">) {
  await connection();
  const { token } = await params;
  const link = await data.classReportLinks.open(token);
  if (!link) {
    return (
      <KioskTemplate>
        <h1 className="font-display text-5xl leading-none">This link no longer works</h1>
        <p className="mt-4 text-xl text-muted-foreground">Ask a leader for a new one, or sign in to write the report.</p>
      </KioskTemplate>
    );
  }
  const { service, classes, logoText } = link;
  return (
    <KioskTemplate campusText={logoText}>
      <ClassReportLinkHome
        serviceText={`${service.name}, ${formatDate(service.date, "long")}, ${service.startTime}`}
        classes={classes}
        find={linkFindWorkersAction.bind(null, token)}
        submit={linkSubmitReportAction.bind(null, token)}
      />
    </KioskTemplate>
  );
}
