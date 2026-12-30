import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/atoms/StatusDot";
import { AttendanceRegister } from "@/components/organisms/AttendanceRegister";
import { DeleteService } from "@/components/organisms/DeleteService";
import { ServiceControls } from "@/components/organisms/ServiceControls";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import {
  closeServiceAction,
  correctAttendanceAction,
  deleteServiceAction,
  loadRegisterAction,
  markAttendanceAction,
  updateServiceAction,
} from "@/features/services/actions";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Service" };

export default async function ServicePage({ params }: PageProps<"/services/[id]">) {
  const actor = await requireCampusPage("services.view");
  const { id } = await params;
  const { service, ...register } = await loadOrStop(data.attendance.register(actor, id));
  const isOpen = service.status === "open";
  const canPlan = can(actor, "schedules.manage");
  const nobodyYet = isOpen && canPlan && (await data.schedules.get(actor, id)).rows.every((row) => row.people.length === 0);
  const { name, date, startTime } = service;

  return (
    <DetailPageTemplate
      back={{ href: "/services", label: "Services" }}
      title={name}
      summary={
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            {formatDate(date, "long")}, {startTime}
          </span>
          <StatusDot tone={isOpen ? "success" : "neutral"} label={isOpen ? "Open" : "Closed"} />
        </p>
      }
      action={
        <div className="flex flex-wrap gap-3">
          {isOpen ? (
            <Button asChild variant="outline">
              <Link href={`/services/${id}/pickup`}>Pickup</Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={`/schedule/${id}`}>Schedule</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/services/${id}/workers`}>Worker attendance</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/services/${id}/class-reports`}>Class reports</Link>
          </Button>
          {!isOpen ? (
            <Button asChild variant="outline">
              <Link href={`/services/${id}/report`}>Service report</Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={`/services/${id}/print`}>Printable register</Link>
          </Button>
          {isOpen && can(actor, "services.manage") ? (
            <ServiceControls
              mode="edit"
              serviceId={id}
              initial={{ name, date, startTime }}
              update={updateServiceAction}
              close={closeServiceAction}
            />
          ) : null}
        </div>
      }
    >
      {nobodyYet ? (
        <Alert>
          <AlertTitle>Nobody is on the schedule yet</AlertTitle>
          <AlertDescription>
            <p>
              <Link href={`/schedule/${id}/edit`} className="underline underline-offset-4">
                Say who serves where
              </Link>
              , so each worker sees their duty and you can mark who came.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}
      <AttendanceRegister
        // A correction or closing changes what the server holds, so the register starts again from it.
        key={`${service.status}-${isOpen ? "" : register.rows.map((row) => row.status?.[0]).join("")}`}
        serviceId={id}
        isOpen={isOpen}
        register={register}
        mark={markAttendanceAction}
        load={loadRegisterAction}
        correct={!isOpen && can(actor, "attendance.correct") ? correctAttendanceAction : undefined}
      />
      {can(actor, "services.delete") ? (
        <DeleteService serviceId={id} name={name} date={formatDate(date, "long")} present={service.present} deleteService={deleteServiceAction} />
      ) : null}
    </DetailPageTemplate>
  );
}
