"use client";

import { StatusDot } from "@/components/atoms/StatusDot";
import { PickupWarning, type ViewWarning } from "@/components/organisms/PickupWarning";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatPhone } from "@/lib/phone";

export type CollectorOption = { id: string; fullName: string; relationship: string; phone: string; photoFileId: string | null; isUnchecked: boolean };
export type ReleaseChild = {
  checkInId: string;
  familyId: string;
  name: string;
  hasWarning: boolean;
  collectors: CollectorOption[];
  /** The only person who may collect. Null when a teacher marked the child. */
  signedInBy: { codeId: string; fullName: string; relationship: string; phone: string } | null;
};
export type CollectorChoice = { collectorId: string; checked: boolean };
type CollectorFieldsProps = {
  /** Children of one family. */
  items: ReleaseChild[];
  /** Says whose family this is, when there are several children. */
  showNames: boolean;
  countryCode: string;
  choice: CollectorChoice;
  onChange: (choice: CollectorChoice) => void;
  viewWarning: ViewWarning;
  onWarningShown: (checkInId: string) => void;
};

/** A person counts as unchecked when that is so for any of the children. */
export function collectorsOf(items: ReleaseChild[]): CollectorOption[] {
  const unchecked = new Set(items.flatMap((item) => item.collectors.filter((person) => person.isUnchecked).map((person) => person.id)));
  return items[0].collectors.map((person) => ({ ...person, isUnchecked: unchecked.has(person.id) }));
}

/** Who collects the children of one family. Nobody is chosen at first. */
export function CollectorFields({ items, showNames, countryCode, choice, onChange, viewWarning, onWarningShown }: CollectorFieldsProps) {
  const { familyId } = items[0];
  const collectors = collectorsOf(items);
  const needsCheck = collectors.some((person) => person.id === choice.collectorId && person.isUnchecked);
  const names = items.map((item) => item.name).join(", ");
  return (
    <div className="grid grid-cols-1 gap-4">
      {items.map((item) =>
        item.hasWarning ? (
          <div key={item.checkInId} className="grid gap-2">
            {showNames ? <p className="font-medium">{item.name}</p> : null}
            <PickupWarning checkInId={item.checkInId} viewWarning={viewWarning} onShown={() => onWarningShown(item.checkInId)} />
          </div>
        ) : null,
      )}
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">{showNames ? `Who is collecting ${names}?` : "Who is collecting?"}</legend>
        <div className="divide-y rounded-xl border">
          {collectors.map((person) => (
            <label key={person.id} className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2 has-checked:bg-accent">
              <input
                type="radio"
                name={`collector-${familyId}`}
                value={person.id}
                checked={choice.collectorId === person.id}
                onChange={() => onChange({ collectorId: person.id, checked: false })}
                className="size-5 shrink-0 accent-primary"
              />
              <Avatar size="lg">
                {person.photoFileId ? <AvatarImage src={`/files/${person.photoFileId}`} alt="" /> : null}
                <AvatarFallback>{person.fullName[0]}</AvatarFallback>
              </Avatar>
              <span className="min-w-0">
                <span className="block font-medium">{person.fullName}</span>
                <span className="block text-sm text-muted-foreground">
                  {person.relationship}, {formatPhone(person.phone, countryCode)}
                </span>
                {person.isUnchecked ? <StatusDot tone="warning" label="Not checked by a worker yet" className="text-sm" /> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {needsCheck ? (
        <div className="grid gap-2 rounded-xl bg-warning-soft p-4 text-warning">
          <p>
            {items.length > 1 ? "One of these children" : "This child"} or this person was registered on a phone, not by a worker. Make sure the child
            knows them. If the parent sent them, call the parent first. If you are not sure, do not release the child. Ask the HOD.
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
            <input
              type="checkbox"
              checked={choice.checked}
              onChange={(event) => onChange({ ...choice, checked: event.target.checked })}
              className="size-5 shrink-0 accent-primary"
            />
            I have checked who this person is
          </label>
        </div>
      ) : null}
    </div>
  );
}
