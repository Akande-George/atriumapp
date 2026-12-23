"use client";

import { UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { StatusDot, type StatusTone } from "@/components/atoms/StatusDot";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { Pager } from "@/components/molecules/Pager";
import { SearchField } from "@/components/molecules/SearchField";
import type { SelectOption } from "@/components/molecules/SelectField";
import { ShareText } from "@/components/molecules/ShareText";
import { StaffForm } from "@/components/organisms/StaffForm";
import { Button } from "@/components/ui/button";
import type { StaffInviteValues } from "@/features/organisation/schemas";
import { useAction } from "@/hooks/use-action";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";
import { ROLE_LABELS, STAFF_STATUS_LABELS } from "@/lib/labels";
import type { StaffStatus } from "@/types";

const TONES: Record<StaffStatus, StatusTone> = { invited: "info", active: "success", inactive: "neutral" };

export type StaffListItem = StaffInviteValues & {
  id: string;
  status: StaffStatus;
  campusName: string | null;
  canEdit: boolean;
};
type StaffListProps = {
  staff: StaffListItem[];
  roles: SelectOption[];
  /** False when a head admin is looking at all campuses together. */
  canInvite: boolean;
  invite: ServerAction<StaffInviteValues>;
  update: ServerAction<Pick<StaffInviteValues, "role"> & { staffId: string }>;
  setStatus: ServerAction<{ staffId: string; status: "active" | "inactive" }>;
  /** Gives the secret part of the link. */
  passwordLink: ServerAction<{ staffId: string }, string>;
};

export function StaffList({ staff, roles, canInvite, invite, update, setStatus, passwordLink }: StaffListProps) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<StaffListItem | "new" | null>(null);
  const [invitation, setInvitation] = useState<{ name: string; link: string } | null>(null);
  const status = useAction(setStatus);
  const link = useAction(async ({ id, fullName }: StaffListItem) => {
    const result = await passwordLink({ staffId: id });
    // The secret sits after "#", which browsers never send to a server, so it stays out of logs.
    if (result.ok) setInvitation({ name: fullName, link: `${window.location.origin}/welcome#${result.data}` });
    return result;
  });
  const member = editing === "new" || !editing ? undefined : editing;
  const term = search.trim().toLowerCase();
  const found = staff.filter((item) => `${item.fullName} ${item.email}`.toLowerCase().includes(term));
  const { shown, pager } = usePages(found, term);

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
      <FormError message={status.error ?? link.error} />
      {shown.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No staff match that search.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {shown.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-medium">{item.fullName}</p>
                <p className="text-sm break-words text-muted-foreground">{item.email}</p>
                <p className="text-sm">{[ROLE_LABELS[item.role], item.campusName].filter(Boolean).join(" · ")}</p>
              </div>
              <StatusDot tone={TONES[item.status]} label={STAFF_STATUS_LABELS[item.status]} />
              {item.canEdit ? (
                <div className="flex flex-wrap gap-2">
                  {canInvite ? (
                    <Button variant="outline" onClick={() => setEditing(item)} aria-label={`Change access for ${item.fullName}`}>
                      Change access
                    </Button>
                  ) : null}
                  {item.status === "inactive" ? null : (
                    <Button variant="outline" disabled={link.pending} onClick={() => link.run(item)} aria-label={`Password link for ${item.fullName}`}>
                      Password link
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={status.pending}
                    onClick={() => status.run({ staffId: item.id, status: item.status === "inactive" ? "active" : "inactive" })}
                    aria-label={`${item.status === "inactive" ? "Turn on" : "Turn off"}: ${item.fullName}`}
                  >
                    {item.status === "inactive" ? "Turn on" : "Turn off"}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Pager {...pager} />
      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={member ? `Change access for ${member.fullName}` : "Invite staff"}
        description={
          member ? "Changes apply straight away." : "Atrium does not send email. After adding someone, choose Password link beside their name and send it to them."
        }
      >
          <StaffForm
            key={member?.id ?? "new"}
            member={member}
            roles={roles}
            save={({ role, ...person }) =>
              member
                ? update({ staffId: member.id, role })
                : invite({ ...person, role })
            }
            onSaved={() => setEditing(null)}
          />
      </FormDialog>
      <FormDialog
        open={invitation !== null}
        onClose={() => setInvitation(null)}
        title={`Password link for ${invitation?.name ?? ""}`}
        description="Send this to them only. They choose a password and are signed in. It works once, for 3 days. Earlier links no longer work, and they are signed out until they use this one or their password."
      >
        <p className="rounded-lg border p-4 text-sm break-all">{invitation?.link}</p>
        <div className="flex flex-wrap gap-3">
          <ShareText text={`Choose your password for Atrium: ${invitation?.link ?? ""}`} label="the password link" />
        </div>
      </FormDialog>
    </div>
  );
}
