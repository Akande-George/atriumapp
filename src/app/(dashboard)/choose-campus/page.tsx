import type { Metadata } from "next";
import { CampusSwitcher } from "@/components/molecules/CampusSwitcher";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { selectCampusAction } from "@/features/auth/actions";
import { requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Choose a campus" };

export default async function ChooseCampusPage() {
  const actor = await requirePage("campuses.manage");
  const campuses = await data.campuses.list(actor);
  return (
    <ListPageTemplate title="Choose a campus" description="That page shows one campus at a time.">
      <div className="max-w-sm">
        <CampusSwitcher
          campuses={campuses.map(({ id, name }) => ({ id, name }))}
          selectedId={actor.campusId}
          selectCampus={selectCampusAction}
        />
      </div>
    </ListPageTemplate>
  );
}
