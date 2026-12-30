"use client";

import { useState } from "react";
import { ChildPicker, type PickableChild } from "@/components/molecules/ChildPicker";
import { FormError } from "@/components/molecules/FormError";
import { PickupCode } from "@/components/molecules/PickupCode";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { FamilyPicker, type FamilyOption } from "@/components/organisms/FamilyPicker";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type Options = { people: { id: string; fullName: string; relationship: string }[]; children: PickableChild[] };
type BroughtBy = { personId: string } | { name: string; phone: string };
type DeskSignInProps = {
  services: { id: string; name: string; startTime: string }[];
  countryCode: string;
  searchFamilies: ServerAction<{ query: string }, FamilyOption[]>;
  loadOptions: ServerAction<{ serviceId: string; familyId: string }, Options>;
  signIn: ServerAction<{ serviceId: string; familyId: string; childIds: string[]; broughtBy: BroughtBy }, { code: string }>;
};

const OTHER = "other";

/** For staff signing children in when a parent cannot use their own phone. */
export function DeskSignIn({ services, countryCode, searchFamilies, loadOptions, signIn }: DeskSignInProps) {
  const [serviceId, setServiceId] = useState(services[0].id);
  const [family, setFamily] = useState<FamilyOption | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [person, setPerson] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const load = useAction(loadOptions, { onSuccess: setOptions });
  const confirm = useAction(signIn, { onSuccess: (result) => setCode(result.code) });

  function reset() {
    setFamily(null);
    setOptions(null);
    setChosen([]);
    setPerson("");
    setName("");
    setPhone("");
    setCode(null);
  }

  const isOther = person === OTHER;
  const isPersonReady = isOther ? name.trim() !== "" && phone.trim().length >= 5 : person !== "";

  if (code) {
    return (
      <div className="grid max-w-xl gap-6">
        <p role="status">Signed in. Give this code to the person who brought the children. Write it down for them if they have no phone.</p>
        <PickupCode code={code} />
        <p>They need it to collect the children, and nobody else can collect with it. It is not shown again.</p>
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
              <ChildPicker items={options.children} chosen={chosen} onChange={setChosen} />
              <SelectField
                label="Who is bringing them?"
                placeholder="Choose a person"
                options={[
                  ...options.people.map((item) => ({ value: item.id, label: `${item.fullName}, ${item.relationship}` })),
                  { value: OTHER, label: "Someone else" },
                ]}
                value={person}
                onChange={(event) => setPerson(event.target.value)}
              />
              {isOther ? (
                <>
                  <TextField label="Their full name" autoComplete="off" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
                  <TextField label="Their phone number" type="tel" autoComplete="off" value={phone} onChange={(event) => setPhone(event.target.value)} />
                </>
              ) : null}
              <FormError message={confirm.error} />
              <Button
                size="lg"
                disabled={chosen.length === 0 || !isPersonReady}
                loading={confirm.pending}
                onClick={() =>
                  confirm.run({ serviceId, familyId: family.id, childIds: chosen, broughtBy: isOther ? { name, phone } : { personId: person } })
                }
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
