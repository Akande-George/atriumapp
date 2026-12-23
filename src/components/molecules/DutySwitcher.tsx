"use client";

import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type DutySwitcherProps = {
  duties: { serviceId: string; label: string }[];
  selectedId: string;
  selectDuty: ServerAction<{ serviceId: string }>;
};

/** For someone serving at two services that are open together. */
export function DutySwitcher({ duties, selectedId, selectDuty }: DutySwitcherProps) {
  const { run, pending, error } = useAction(selectDuty);
  return (
    <div className="grid gap-2">
      <SelectField
        label="Your duty now"
        value={selectedId}
        disabled={pending}
        options={duties.map(({ serviceId, label }) => ({ value: serviceId, label }))}
        onChange={(event) => run({ serviceId: event.target.value })}
      />
      <FormError message={error} />
    </div>
  );
}
