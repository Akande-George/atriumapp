import type { Metadata } from "next";
import { ImportFile } from "@/components/organisms/ImportFile";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { requireCampusPage } from "@/features/session";
import { importWorkersAction, previewWorkerImportAction } from "@/features/workers/actions";
import { WORKER_IMPORT_COLUMNS } from "@/lib/import-columns";

export const metadata: Metadata = { title: "Import workers" };

export default async function ImportWorkersPage() {
  await requireCampusPage("workers.manage");
  return (
    <DetailPageTemplate back={{ href: "/workers", label: "Workers" }} title="Import workers">
      <ImportFile
        columns={WORKER_IMPORT_COLUMNS}
        fileName="atrium-workers.csv"
        one="worker"
        many="workers"
        intro="Use one row for each worker."
        hint="Write a birthday as 31/03 or 31/03/1990, and other dates as 2020-03-31 or 31/03/2020. Without a date joined, today is used. Importing does not give anyone an account to sign in with."
        doneHref="/workers"
        preview={previewWorkerImportAction}
        importRows={importWorkersAction}
      />
    </DetailPageTemplate>
  );
}
