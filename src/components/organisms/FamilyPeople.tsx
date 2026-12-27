"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { PageSection } from "@/components/molecules/PageSection";
import { PersonForm } from "@/components/organisms/PersonForm";
import { PhotoUpload } from "@/components/organisms/PhotoUpload";
import { Button } from "@/components/ui/button";
import type { PersonValues } from "@/features/children/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { formatPhone } from "@/lib/phone";

type Person = {
  id: string;
  fullName: string;
  relationship: string;
  phone: string;
  whatsapp?: string | null;
  email?: string | null;
  photoFileId?: string | null;
};
export type FamilyPeopleActions = {
  save: ServerAction<{ familyId: string; personId: string | null; person: PersonValues }>;
  remove: ServerAction<{ personId: string }>;
  savePhoto?: ServerAction<FormData>;
};
type FamilyPeopleProps = {
  familyId: string;
  kind: "parent" | "pickup";
  people: Person[];
  countryCode: string;
  /** Left out for people who may only look. */
  actions?: FamilyPeopleActions;
};

const TEXT = {
  parent: { title: "Parents and guardians", add: "Add parent", description: "Any parent here can sign in and receive the children with their phone number." },
  pickup: { title: "Authorised pickup list", add: "Add pickup person", description: "Other people who may bring or collect the children, with their own phone number." },
};
const none = async () => ({ ok: false as const, message: "" });

export function FamilyPeople({ familyId, kind, people, countryCode, actions }: FamilyPeopleProps) {
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const removal = useAction(actions?.remove ?? none, { success: "Removed" });
  const person = editing === "new" || !editing ? undefined : editing;
  const text = TEXT[kind];

  return (
    <PageSection
      title={text.title}
      description={text.description}
      action={
        actions ? (
          <Button variant="outline" onClick={() => setEditing("new")}>
            {text.add}
          </Button>
        ) : undefined
      }
    >
      <FormError message={removal.error} />
      {people.length === 0 ? (
        <p className="text-muted-foreground">Nobody has been added yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {people.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-4 p-4">
              {kind === "pickup" ? (
                <PhotoUpload
                  target="pickup"
                  id={item.id}
                  initials={item.fullName[0]}
                  photoFileId={item.photoFileId ?? null}
                  label={item.fullName}
                  save={actions?.savePhoto}
                />
              ) : null}
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium">{item.fullName}</p>
                <p className="text-sm break-words text-muted-foreground">
                  {[item.relationship, formatPhone(item.phone, countryCode), item.email].filter(Boolean).join(" · ")}
                </p>
              </div>
              {actions ? (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setEditing(item)} aria-label={`Edit ${item.fullName}`}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    loading={removal.running?.personId === item.id}
                    disabled={removal.pending}
                    onClick={() => removal.run({ personId: item.id })}
                    aria-label={`Remove ${item.fullName}`}
                  >
                    Remove
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {actions ? (
        <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={person ? "Edit details" : text.add} description={text.description}>
          <PersonForm
            key={person?.id ?? "new"}
            person={
              person && {
                ...person,
                phone: formatPhone(person.phone, countryCode),
                whatsapp: person.whatsapp ? formatPhone(person.whatsapp, countryCode) : "",
              }
            }
            withContactDetails={kind === "parent"}
            save={(values) => actions.save({ familyId, personId: person?.id ?? null, person: values })}
            onSaved={() => setEditing(null)}
          />
        </FormDialog>
      ) : null}
    </PageSection>
  );
}
