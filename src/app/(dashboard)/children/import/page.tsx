import type { Metadata } from "next";
import { ImportChildren } from "@/components/organisms/ImportChildren";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { importChildrenAction, previewImportAction } from "@/features/children/actions";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Import children" };

export default async function ImportPage() {
  await requireCampusPage("children.manage");
  return (
    <DetailPageTemplate back={{ href: "/children", label: "Children" }} title="Import children">
      <ImportChildren preview={previewImportAction} importRows={importChildrenAction} />
    </DetailPageTemplate>
  );
}
