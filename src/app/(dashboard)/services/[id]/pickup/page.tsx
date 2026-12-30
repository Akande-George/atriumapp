import type { Metadata } from "next";
import { AutoRefresh } from "@/components/molecules/AutoRefresh";
import { EmptyState } from "@/components/molecules/EmptyState";
import { EnterCodeForm } from "@/components/molecules/EnterCodeForm";
import { PickupList } from "@/components/organisms/PickupList";
import { DetailPageTemplate } from "@/components/templates/DetailPageTemplate";
import { data } from "@/data";
import { enterPickupCodeAction, releaseChildrenAction, releaseManuallyAction, signOutGoneHomeAction, viewPickupWarningAction } from "@/features/services/actions";
import { loadOrStop, requireCampusPage } from "@/features/session";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Pickup" };

export default async function PickupPage({ params }: PageProps<"/services/[id]/pickup">) {
  const actor = await requireCampusPage("pickup.confirm");
  const { id } = await params;
  const [service, children, campus] = await loadOrStop(
    Promise.all([data.services.get(actor, id), data.pickups.listSignedIn(actor, id), data.campuses.get(actor, actor.campusId)]),
  );
  const elsewhere = service.signedIn - children.length;

  return (
    <DetailPageTemplate
      back={{ href: `/services/${id}`, label: service.name }}
      title="Pickup"
      summary={
        <p className="text-muted-foreground">
          {formatDate(service.date, "long")}. {children.length === 1 ? "1 child is" : `${children.length} children are`} still signed in
          {elsewhere > 0 ? `, and ${elsewhere} more in other classes` : ""}.
        </p>
      }
    >
      <AutoRefresh seconds={10} />
      {children.length === 0 ? (
        <EmptyState title="Everyone has been collected" description="Children appear here once they are signed in." />
      ) : (
        <>
          {children.some((child) => child.needsCode && !child.requestedAt) ? <EnterCodeForm serviceId={id} enterCode={enterPickupCodeAction} /> : null}
          <PickupList
            items={children}
            countryCode={campus.phoneCountryCode}
            viewWarning={viewPickupWarningAction}
            release={releaseChildrenAction}
            signOutGoneHome={can(actor, "release.manual") ? signOutGoneHomeAction : undefined}
            releaseManually={can(actor, "release.manual") ? releaseManuallyAction : undefined}
          />
        </>
      )}
    </DetailPageTemplate>
  );
}
