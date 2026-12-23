import type { Metadata } from "next";
import { WorkerForm } from "@/components/organisms/WorkerForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { requireCampusPage } from "@/features/session";
import { createWorkerAction } from "@/features/workers/actions";
import { workerFormOptions } from "@/features/workers/form-options";
import { todayIn } from "@/lib/dates";

export const metadata: Metadata = { title: "Add worker" };

export default async function NewWorkerPage() {
  const actor = await requireCampusPage("workers.manage");
  const [options, campus] = await Promise.all([workerFormOptions(actor, null), data.campuses.get(actor, actor.campusId)]);
  return (
    <DetailPageTemplate back={{ href: "/workers", label: "Workers" }} title="Add worker">
      <WorkerForm
        {...options}
        initial={{
          fullName: "",
          roleTitle: "Teacher",
          phone: "",
          email: "",
          birthDay: "",
          birthMonth: "",
          birthYear: "",
          dateJoined: todayIn(campus.timezone),
          classIds: [],
          ...(options.accounts ? { staffId: "" } : {}),
        }}
        save={createWorkerAction}
      />
    </DetailPageTemplate>
  );
}
