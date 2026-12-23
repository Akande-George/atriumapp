"use client";

import { UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { StatusDot, type StatusTone } from "@/components/atoms/StatusDot";
import { FormError } from "@/components/molecules/FormError";
import { SearchField } from "@/components/molecules/SearchField";
import type { SelectOption } from "@/components/molecules/SelectField";
import { StaffForm } from "@/components/organisms/StaffForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { StaffInviteValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { ROLE_LABELS, STAFF_STATUS_LABELS } from "@/lib/labels";
import type { StaffStatus } from "@/types";

const TONES: Record<StaffStatus, StatusTone> = { invited: "info", active: "success", inactive: "neutral" };
const NEXT_STEP: Record<StaffStatus, string> = { invited: "Accept invitation", active: "Turn off", inactive: "Turn on" };

export type StaffListItem = StaffInviteValues & {
  id: string;
  status: StaffStatus;
  campusName: string | null;
  scope: string;
  canEdit: boolean;
};
type StaffListProps = {
  staff: StaffListItem[];
  roles: SelectOption[];
  blocks: SelectOption[];
  classes: SelectOption[];
  /** False when a church admin is looking at all campuses together. */
  canInvite: boolean;
  invite: ServerAction<StaffInviteValues>;
  update: ServerAction<Pick<StaffInviteValues, "role" | "blockIds" | "classIds"> & { staffId: string }>;
  setStatus: ServerAction<{ staffId: string; status: "active" | "inactive" }>;
};

export function StaffList({ staff, roles, blocks, classes, canInvite, invite, update, setStatus }: StaffListProps) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<StaffListItem | "new" | null>(null);
  const status = useAction(setStatus);
  const member = editing === "new" || !editing ? undefined : editing;
  const term = search.trim().toLowerCase();
  const shown = staff.filter((item) => `${item.fullName} ${item.email}`.toLowerCase().includes(term));

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <SearchField label="Search staff" placeholder="Search by name or email" value={search} onValueChange={setSearch} />
        </div>
        {canInvite ? (
          <Button onClick={() => setEditing("new")}>
            <UserPlusIcon aria-hidden />
            Invite staff
          </Button>
        ) : null}
      </div>
      <FormError message={status.error} />
      {shown.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No staff match that search.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {shown.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-medium">{item.fullName}</p>
                <p className="text-sm break-words text-muted-foreground">{item.email}</p>
                <p className="text-sm">{[ROLE_LABELS[item.role], item.scope, item.campusName].filter(Boolean).join(" · ")}</p>
              </div>
              <StatusDot tone={TONES[item.status]} label={STAFF_STATUS_LABELS[item.status]} />
              {item.canEdit ? (
                <div className="flex flex-wrap gap-2">
                  {canInvite ? (
                    <Button variant="outline" onClick={() => setEditing(item)} aria-label={`Change access for ${item.fullName}`}>
                      Change access
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    disabled={status.pending}
                    onClick={() => status.run({ staffId: item.id, status: item.status === "active" ? "inactive" : "active" })}
                    aria-label={`${NEXT_STEP[item.status]}: ${item.fullName}`}
                  >
                    {NEXT_STEP[item.status]}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{member ? `Change access for ${member.fullName}` : "Invite staff"}</DialogTitle>
            <DialogDescription>
              {member
                ? "Changes apply straight away."
                : "This demo does not send email. Use Accept invitation in the list to turn the account on."}
            </DialogDescription>
          </DialogHeader>
          <StaffForm
            key={member?.id ?? "new"}
            member={member}
            roles={roles}
            blocks={blocks}
            classes={classes}
            save={({ role, blockIds, classIds, ...person }) =>
              member
                ? update({ staffId: member.id, role, blockIds, classIds })
                : invite({ ...person, role, blockIds, classIds })
            }
            onSaved={() => setEditing(null)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
