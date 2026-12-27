"use client";

import { useState } from "react";
import { ChildPicker, type PickableChild } from "@/components/molecules/ChildPicker";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { FamilyPicker, type FamilyOption } from "@/components/organisms/FamilyPicker";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type DeskSignInProps = {
  services: { id: string; name: string; startTime: string }[];
  countryCode: string;
  searchFamilies: ServerAction<{ query: string }, FamilyOption[]>;
  loadOptions: ServerAction<{ serviceId: string; familyId: string }, PickableChild[]>;
  signIn: ServerAction<{ serviceId: string; familyId: string; childIds: string[] }>;
};

/** For staff signing children in when a parent cannot use their own phone. */
export function DeskSignIn({ services, countryCode, searchFamilies, loadOptions, signIn }: DeskSignInProps) {
  const [serviceId, setServiceId] = useState(services[0].id);
  const [family, setFamily] = useState<FamilyOption | null>(null);
  const [options, setOptions] = useState<PickableChild[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const load = useAction(loadOptions, { onSuccess: setOptions });
  const confirm = useAction(signIn, { onSuccess: () => setSignedIn(true) });

  function reset() {
    setFamily(null);
    setOptions(null);
    setChosen([]);
    setSignedIn(false);
  }

  if (signedIn) {
    return (
      <div className="grid max-w-xl gap-6">
        <p role="status">Signed in. To collect, the parent scans the code at the door, or comes to the teacher.</p>
        <Button className="w-fit" onClick={reset}>
          Next family
        </Button>
      </div>
    );
  }
  return (
    <div className="grid max-w-xl grid-cols-1 gap-6">
      {services.length > 1 ? (
        <SelectField
          label="Service"
          options={services.map((service) => ({ value: service.id, label: `${service.name}, ${service.startTime}` }))}
          value={serviceId}
          onChange={(event) => {
            setServiceId(event.target.value);
            reset();
          }}
        />
      ) : null}
      {family ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
            <p className="font-medium">{family.guardianName}</p>
            <Button variant="outline" onClick={reset}>
              Choose another family
            </Button>
          </div>
          <FormError message={load.error} />
          {options ? (
            <>
              <ChildPicker items={options} chosen={chosen} onChange={setChosen} />
              <FormError message={confirm.error} />
              <Button
                size="lg"
                disabled={chosen.length === 0} loading={confirm.pending}
                onClick={() => confirm.run({ serviceId, familyId: family.id, childIds: chosen })}
              >
                {confirm.pending ? "Signing in" : "Sign in"}
              </Button>
            </>
          ) : load.error ? null : (
            <p role="status">Loading children</p>
          )}
        </>
      ) : (
        <FamilyPicker
          countryCode={countryCode}
          search={searchFamilies}
          onPick={(option) => {
            setFamily(option);
            load.run({ serviceId, familyId: option.id });
          }}
        />
      )}
    </div>
  );
}
