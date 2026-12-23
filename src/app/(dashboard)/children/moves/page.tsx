import type { Metadata } from "next";
import { PageSection } from "@/components/molecules/PageSection";
import { MovesList } from "@/components/organisms/MovesList";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { confirmMovesAction } from "@/features/children/actions";
import { requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Ready to move up" };

export default async function MovesPage() {
  const actor = await requirePage("children.manage");
  const { moveUp, graduate } = await data.children.listMoves(actor);
  return (
    <DetailPageTemplate back={{ href: "/children", label: "Children" }} title="Ready to move up">
      <PageSection title="Next class" description="These children have had a birthday that takes them past their class.">
        {moveUp.length > 0 ? (
          <MovesList moves={moveUp} verb="Move up" confirm={confirmMovesAction} />
        ) : (
          <p className="text-muted-foreground">Everyone is in the right class for their age.</p>
        )}
      </PageSection>
      <PageSection title="Ready to graduate" description="Graduates keep their history but leave the register.">
        {graduate.length > 0 ? (
          <MovesList moves={graduate} verb="Graduate" confirm={confirmMovesAction} />
        ) : (
          <p className="text-muted-foreground">Nobody is ready to graduate.</p>
        )}
      </PageSection>
    </DetailPageTemplate>
  );
}
