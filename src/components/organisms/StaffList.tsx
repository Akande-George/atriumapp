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
import type { ActionResult, ServerAction } from "@/lib/action-result";
import { ROLE_LABELS, STAFF_STATUS_LABELS } from "@/lib/labels";
import type { StaffStatus } from "@/types";

/** What the server gives back. The token is the secret part of the link. */
type PasswordLink = { token: string; email: "sent" | "failed" | "off" };
type Invitation = { name: string; link: string; note: string };

const NOTES: Record<PasswordLink["email"], (address: string) => string> = {
  sent: (address) => `Emailed to ${address}. If it does not arrive, look in the spam folder or send them this link yourself.`,
  failed: () => "The email could not be sent. Send them this link yourself.",
  off: () => "Send this link to them yourself. No email was sent.",
};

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
  invite: ServerAction<StaffInviteValues, PasswordLink>;
  update: ServerAction<Pick<StaffInviteValues, "role"> & { staffId: string }>;
  setStatus: ServerAction<{ staffId: string; status: "active" | "inactive" }>;
  passwordLink: ServerAction<{ staffId: string }, PasswordLink>;
};

export function StaffList({ staff, roles, canInvite, invite, update, setStatus, passwordLink }: StaffListProps) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<StaffListItem | "new" | null>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const status = useAction(setStatus);
  const showLink = (name: string, address: string, { token, email }: PasswordLink) =>
    // The secret sits after "#", which browsers never send to a server, so it stays out of logs.
    setInvitation({ name, link: `${window.location.origin}/welcome#${token}`, note: NOTES[email](address) });
  const link = useAction(async ({ id, fullName, email }: StaffListItem) => {
    const result = await passwordLink({ staffId: id });
    if (result.ok) showLink(fullName, email, result.data);
    return result;
  });
  async function add(person: StaffInviteValues): Promise<ActionResult> {
    const result = await invite(person);
    if (!result.ok) return result;
    showLink(person.fullName, person.email, result.data);
    return { ok: true, data: undefined };
  }
  const member = editing === "new" || !editing ? undefined : editing;
  const term = search.trim().toLowerCase();
  const found = staff.filter((item) => `${item.fullName} ${item.email}`.toLowerCase().includes(term));
  const { shown, pager } = usePages(found, term);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <SearchField label="Search Atrium Leaders" placeholder="Search by name or email" value={search} onValueChange={setSearch} />
        </div>
        {canInvite ? (
          <Button onClick={() => setEditing("new")}>
            <UserPlusIcon aria-hidden />
            Invite Atrium Leader
          </Button>
        ) : null}
      </div>
      <FormError message={status.error ?? link.error} />
      {shown.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No Atrium Leaders match that search.</p>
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
                    <Button
                      variant="outline"
                      loading={link.running?.id === item.id}
                      disabled={link.pending}
                      onClick={() => link.run(item)}
                      aria-label={`Password link for ${item.fullName}`}
                    >
                      Password link
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    loading={status.running?.staffId === item.id}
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
        title={member ? `Change access for ${member.fullName}` : "Invite Atrium Leader"}
        description={
          member ? "Changes apply straight away." : "They get a link to choose their own password."
        }
      >
          <StaffForm
            key={member?.id ?? "new"}
            member={member}
            roles={roles}
            save={(person) => (member ? update({ staffId: member.id, role: person.role }) : add(person))}
            onSaved={() => setEditing(null)}
          />
      </FormDialog>
      <FormDialog
        open={invitation !== null}
        onClose={() => setInvitation(null)}
        title={`Password link for ${invitation?.name ?? ""}`}
        description="They choose a password and are signed in. It works once, for 3 days. Earlier links no longer work, and they are signed out until they use this one or their password."
      >
        <p className="font-medium break-words">{invitation?.note}</p>
        <p className="rounded-lg border p-4 text-sm break-all">{invitation?.link}</p>
        <div className="flex flex-wrap gap-3">
          <ShareText text={`Choose your password for Atrium: ${invitation?.link ?? ""}`} label="the password link" />
        </div>
      </FormDialog>
    </div>
  );
}
