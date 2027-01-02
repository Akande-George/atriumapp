import type { Metadata } from "next";
import { PrintButton } from "@/components/molecules/PrintButton";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { ATTENDANCE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Printable register" };

/** One sheet per class, with room to write if the internet is down. */
export default async function PrintRegisterPage({ params }: PageProps<"/services/[id]/print">) {
  const actor = await requireCampusPage("services.view");
  const { id } = await params;
  const [{ service, rows, classes }, children] = await Promise.all([loadOrStop(data.attendance.register(actor, id)), data.children.list(actor)]);
  const phones = new Map(children.map((child) => [child.id, child.guardianPhoneText]));
  const cell = "border border-foreground/40 px-2 py-2 text-left";

  return (
    <DetailPageTemplate
      back={{ href: `/services/${id}`, label: service.name }}
      title="Printable register"
      summary={<p className="text-muted-foreground print:hidden">Each class prints on its own page. Keep printed registers somewhere safe, then shred them.</p>}
      action={<PrintButton />}
    >
      {classes.map((schoolClass) => (
        <section key={schoolClass.id} className="break-after-page last:break-after-auto" aria-label={schoolClass.name}>
          <h2 className="text-lg font-semibold">{schoolClass.name}</h2>
          <p className="mb-3 text-sm">
            {service.name}, {formatDate(service.date, "long")}, {service.startTime}
          </p>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Register for ${schoolClass.name}`}>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={cell}>Name</th>
                  <th className={cell}>Age</th>
                  <th className={cell}>Parent&apos;s phone</th>
                  <th className={cell}>Care notes</th>
                  <th className={`${cell} w-24`}>Mark</th>
                  <th className={`${cell} min-w-28`}>Collected by</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((row) => row.classId === schoolClass.id)
                  .map((row) => (
                    <tr key={row.childId} className="break-inside-avoid">
                      <td className={cell}>{row.name}</td>
                      <td className={cell}>{row.ageYears}</td>
                      <td className={`${cell} whitespace-nowrap`}>{phones.get(row.childId)}</td>
                      <td className={cell}>{row.hasCareAlert ? "Yes, ask" : ""}</td>
                      <td className={cell}>{row.status ? ATTENDANCE_LABELS[row.status] : ""}</td>
                      <td className={cell} />
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </DetailPageTemplate>
  );
}
