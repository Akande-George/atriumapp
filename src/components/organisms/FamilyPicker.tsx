"use client";

import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { formatPhone } from "@/lib/phone";

export type FamilyOption = { id: string; guardianName: string; guardianPhone: string; childNames: string[] };
type FamilyPickerProps = {
  countryCode: string;
  search: ServerAction<{ query: string }, FamilyOption[]>;
  onPick: (family: FamilyOption) => void;
};

/** Search runs on a button press. It sends less over a slow connection than searching on every letter. */
export function FamilyPicker({ countryCode, search, onPick }: FamilyPickerProps) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FamilyOption[] | null>(null);
  const { run, pending, error } = useAction(search, { onSuccess: setFound });
  const submit = () => {
    if (query.trim().length >= 3) run({ query });
  };

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <TextField
            label="Find a family"
            description="Type at least 3 letters or digits of a name or phone number."
            value={query}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              submit();
            }}
          />
        </div>
        <Button type="button" variant="outline" disabled={pending || query.trim().length < 3} onClick={submit}>
          {pending ? "Searching" : "Search"}
        </Button>
      </div>
      <FormError message={error} />
      {found?.length === 0 ? <p className="text-sm text-muted-foreground">No family found. Check the spelling or number.</p> : null}
      {found && found.length > 0 ? (
        <ul className="divide-y rounded-xl border">
          {found.map((family) => (
            <li key={family.id}>
              <button
                type="button"
                onClick={() => onPick(family)}
                className="min-h-14 w-full px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
              >
                <span className="block font-medium">{family.guardianName}</span>
                <span className="block text-sm text-muted-foreground">
                  {[formatPhone(family.guardianPhone, countryCode), family.childNames.join(", ")].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
