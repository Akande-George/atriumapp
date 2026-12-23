"use client";

import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

const ALL = "all";

type CampusSwitcherProps = {
  campuses: { id: string; name: string }[];
  selectedId: string | null;
  selectCampus: ServerAction<{ campusId: string | null }>;
};

/** Church admins only. Everyone else sees their campus name as plain text. */
export function CampusSwitcher({ campuses, selectedId, selectCampus }: CampusSwitcherProps) {
  const { run, pending, error } = useAction(selectCampus);
  return (
    <div className="grid gap-2">
      <SelectField
        label="Campus"
        hideLabel
        value={selectedId ?? ALL}
        disabled={pending}
        options={[{ value: ALL, label: "All campuses" }, ...campuses.map(({ id, name }) => ({ value: id, label: name }))]}
        onChange={(event) => run({ campusId: event.target.value === ALL ? null : event.target.value })}
      />
      <FormError message={error} />
    </div>
  );
}
