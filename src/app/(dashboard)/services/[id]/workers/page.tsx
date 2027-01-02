import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { WorkerRegister } from "@/components/organisms/WorkerRegister";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { correctWorkerAction, loadWorkerRegisterAction, markWorkerAction } from "@/features/workers/actions";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Worker attendance" };

export default async function ServiceWorkersPage({ params }: PageProps<"/services/[id]/workers">) {
  const actor = await requireCampusPage("workers.view");
  const canManage = can(actor, "workers.manage");
  const { id } = await params;
  const { service, ...register } = await loadOrStop(data.workerAttendance.register(actor, id));
  const isOpen = service.status === "open";
  return (
    <DetailPageTemplate
      back={{ href: `/services/${id}`, label: service.name }}
      title="Worker attendance"
      summary={
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            {formatDate(service.date, "long")}, {service.startTime}
          </span>
          <StatusDot tone={isOpen ? "success" : "neutral"} label={isOpen ? "Open" : "Closed"} />
        </p>
      }
      action={
        <Button asChild variant="outline">
          <Link href={isOpen && canManage ? `/schedule/${id}/edit` : `/schedule/${id}`}>{isOpen && canManage ? "Change schedule" : "Schedule"}</Link>
        </Button>
      }
    >
      <WorkerRegister
        // A correction changes what the server holds, so the list starts again from it.
        key={`${service.status}-${isOpen ? "" : register.rows.map((row) => row.status?.[0]).join("")}`}
        serviceId={id}
        isOpen={isOpen}
        register={register}
        canChange={can(actor, isOpen ? "attendance.mark" : "attendance.correct")}
        mark={markWorkerAction}
        load={loadWorkerRegisterAction}
        correct={correctWorkerAction}
      />
    </DetailPageTemplate>
  );
}
