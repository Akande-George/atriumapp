import type { Metadata } from "next";
import { ImportFile } from "@/components/organisms/ImportFile";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { importChildrenAction, previewImportAction } from "@/features/children/actions";
import { requireCampusPage } from "@/features/session";
import { IMPORT_COLUMNS } from "@/lib/import-columns";

export const metadata: Metadata = { title: "Import children" };

export default async function ImportPage() {
  await requireCampusPage("children.manage");
  return (
    <DetailPageTemplate back={{ href: "/children", label: "Children" }} title="Import children">
      <ImportFile
        columns={IMPORT_COLUMNS}
        fileName="atrium-import.csv"
        one="child"
        many="children"
        intro="Use one row for each child. Children with the same parent phone number become one family."
        hint="Write dates as 2020-03-31 or 31/03/2020. Data consent must be yes. Without a date joined, a child counts as a first-timer at their next service."
        doneHref="/children"
        preview={previewImportAction}
        importRows={importChildrenAction}
      />
    </DetailPageTemplate>
  );
}
