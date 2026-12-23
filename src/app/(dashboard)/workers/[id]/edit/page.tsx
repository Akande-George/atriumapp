import type { Metadata } from "next";
import { WorkerForm } from "@/components/organisms/WorkerForm";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { updateWorkerAction } from "@/features/workers/actions";
import { workerFormOptions } from "@/features/workers/form-options";

export const metadata: Metadata = { title: "Edit worker" };

export default async function EditWorkerPage({ params }: PageProps<"/workers/[id]/edit">) {
  const actor = await requireCampusPage("workers.manage");
  const { id } = await params;
  const worker = await loadOrStop(data.workers.get(actor, id));
  const options = await workerFormOptions(actor, id);
  const offered = new Set(options.classes.map((item) => item.value));
  return (
    <DetailPageTemplate back={{ href: `/workers/${id}`, label: worker.fullName }} title="Edit worker">
      <WorkerForm
        {...options}
        initial={{
          fullName: worker.fullName,
          roleTitle: worker.roleTitle,
          phone: worker.phone,
          email: worker.email ?? "",
          birthDay: String(worker.birthDay ?? ""),
          birthMonth: String(worker.birthMonth ?? ""),
          birthYear: String(worker.birthYear ?? ""),
          dateJoined: worker.dateJoined,
          classIds: worker.classes.map((item) => item.id).filter((item) => offered.has(item)),
          ...(options.accounts ? { staffId: worker.staffId ?? "" } : {}),
        }}
        save={updateWorkerAction.bind(null, id)}
      />
    </DetailPageTemplate>
  );
}
