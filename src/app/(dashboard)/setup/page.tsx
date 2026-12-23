import type { Metadata } from "next";
import { BlockSetup } from "@/components/organisms/BlockSetup";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import {
  addBlockAction,
  applyLayoutAction,
  assignClassAction,
  finishSetupAction,
  removeBlockAction,
  renameBlockAction,
} from "@/features/organisation/actions";
import { requireCampusPage } from "@/features/session";

export const metadata: Metadata = { title: "Blocks" };

export default async function SetupPage() {
  const actor = await requireCampusPage("setup.manage");
  const layout = await data.setup.getLayout(actor);
  return (
    <ListPageTemplate title="Blocks" description="Past attendance and reports keep the block used on that day.">
      <BlockSetup
        setupComplete={layout.setupComplete}
        blocks={layout.blocks}
        classes={layout.classes.map(({ id, name, group, blockId }) => ({ id, name, group, blockId }))}
        actions={{
          applyLayout: applyLayoutAction,
          addBlock: addBlockAction,
          renameBlock: renameBlockAction,
          removeBlock: removeBlockAction,
          assignClass: assignClassAction,
          finish: finishSetupAction,
        }}
      />
    </ListPageTemplate>
  );
}
