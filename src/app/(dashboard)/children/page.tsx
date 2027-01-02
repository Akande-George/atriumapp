import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ChildList } from "@/components/organisms/ChildList";
import { ShareLink } from "@/components/organisms/ShareLink";
import { ListPageTemplate } from "@/components/templates/ListPageTemplate";
import { Button } from "@/components/ui/button";
import { data } from "@/data";
import { exportChildrenAction } from "@/features/children/actions";
import { publicAddress } from "@/features/kiosk/scan-address";
import { requirePage } from "@/features/session";
import { campusSlug } from "@/lib/campus-link";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Children" };

export default async function ChildrenPage() {
  const actor = await requirePage("children.view");
  const canManage = can(actor, "children.manage");
  const [children, moves, followUps, campus] = await Promise.all([
    data.children.list(actor),
    canManage ? data.children.listMoves(actor) : null,
    actor.campusId && can(actor, "followUps.view") ? data.attendance.followUps(actor).then((result) => result.children) : [],
    actor.campusId ? data.campuses.get(actor, actor.campusId) : null,
  ]);
  const registerAddress = campus ? await publicAddress(`/register/${campusSlug(campus.name)}`) : null;
  const due = moves ? moves.moveUp.length + moves.graduate.length : 0;

  return (
    <ListPageTemplate
      title="Children"
      action={
        can(actor, "children.register") ? (
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/children/register">Register first-timer</Link>
            </Button>
            {canManage ? (
              <>
                <Button asChild variant="outline">
                  <Link href="/children/new">Add child</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/children/import">Import</Link>
                </Button>
              </>
            ) : null}
            {registerAddress ? (
              <ShareLink
                label="Link for parents"
                description="Parents can register their own children here on any day. Nobody needs to open a service."
                address={registerAddress}
              />
            ) : null}
          </div>
        ) : undefined
      }
    >
      {due > 0 ? (
        <Link
          href="/children/moves"
          className="flex min-h-14 items-center justify-between gap-4 rounded-xl bg-info-soft px-4 py-3 text-info outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <span>
            <strong>{due}</strong> {due === 1 ? "child is" : "children are"} ready to move up or graduate
          </span>
          <span className="font-medium underline underline-offset-4">Review</span>
        </Link>
      ) : null}
      {followUps.length > 0 ? (
        <Link
          href="/children/follow-up"
          className="flex min-h-14 items-center justify-between gap-4 rounded-xl bg-warning-soft px-4 py-3 text-warning outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <span>
            <strong>{followUps.length}</strong> {followUps.length === 1 ? "child has" : "children have"} missed several service days in a row
          </span>
          <span className="font-medium underline underline-offset-4">Follow up</span>
        </Link>
      ) : null}
      {children.length === 0 ? (
        <EmptyState title="No children yet" description="Children appear here after they are registered." />
      ) : (
        <ChildList
          key={actor.campusId}
          showCampus={actor.campusId === null}
          exportCsv={can(actor, "data.export") ? exportChildrenAction : undefined}
          items={children.map((child) => ({
            id: child.id,
            name: child.name,
            initials: child.initials,
            photoFileId: child.photoFileId,
            ageYears: child.ageYears,
            classId: child.classId,
            className: child.className,
            classGroup: child.classGroup,
            blockId: child.blockId,
            blockName: child.blockName,
            campusName: child.campusName,
            status: child.status,
            hasCareAlert: child.hasCareAlert,
            missing: child.missing,
            guardianName: child.guardianName,
            guardianPhone: child.guardianPhone,
            guardianPhoneText: child.guardianPhoneText,
          }))}
        />
      )}
    </ListPageTemplate>
  );
}
