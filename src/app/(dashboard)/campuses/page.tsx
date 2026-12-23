import type { Metadata } from "next";
import { CampusList } from "@/components/organisms/CampusList";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { data } from "@/data";
import { createCampusAction, setCampusActiveAction, updateCampusAction } from "@/features/organisation/actions";
import { requirePage } from "@/features/session";

export const metadata: Metadata = { title: "Campuses" };

export default async function CampusesPage() {
  const actor = await requirePage("campuses.manage");
  const campuses = await data.campuses.list(actor);
  return (
    <ListPageTemplate title="Campuses" description="Turning a campus off signs its Atrium Leaders out. Its records are kept.">
      <CampusList
        campuses={campuses.map(({ id, name, address, timezone, phoneCountryCode, logoText, active, setupComplete }) => ({
          id,
          name,
          address,
          timezone,
          phoneCountryCode,
          logoText,
          active,
          setupComplete,
        }))}
        timezones={Intl.supportedValuesOf("timeZone")}
        create={createCampusAction}
        update={updateCampusAction}
        setActive={setCampusActiveAction}
      />
    </ListPageTemplate>
  );
}
