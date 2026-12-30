"use client";

import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { ChildPicker } from "@/components/molecules/ChildPicker";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type PhoneChild = { id: string; firstName: string; className: string; state: "ready" | "signed_in" | "asked" | "collected"; signInTo: string[] };
export type PhoneFamilyView = { isKnown: boolean; children: PhoneChild[] };
/** Someone the parent sent. */
export type SentPerson = { name: string; phone: string };
export type PhoneChildrenActions = {
  signIn: ServerAction<{ phone: string; serviceId: string; childIds: string[]; sent: SentPerson | null }, { code: string }>;
};
type PhoneChildrenProps = PhoneChildrenActions & {
  /** The number that found the children. For a person who was sent, this is the parent's. */
  phone: string;
  sent: SentPerson | null;
  family: PhoneFamilyView;
  services: { id: string; name: string; startTime: string }[];
  onSignedIn: (code: string) => void;
  /** Left out when no service is open today. */
  onAddChild?: () => void;
  onUseAnother: () => void;
};

const NOTES = { signed_in: "Signed in", asked: "The teacher knows you are here", collected: "Collected" };

/** Children can be signed in here. Collecting needs the pickup code, so those who are signed in are only listed. */
export function PhoneChildren(props: PhoneChildrenProps) {
  const { phone, sent, family, services, signIn, onSignedIn, onAddChild, onUseAnother } = props;
  const options = services.filter((service) => family.children.some((child) => child.signInTo.includes(service.id)));
  // With several services open, the parent says which one.
  const [serviceId, setServiceId] = useState(options.length === 1 ? options[0].id : "");
  const ready = family.children.filter((child) => (serviceId ? child.signInTo.includes(serviceId) : child.signInTo.length > 0));
  const [chosen, setChosen] = useState<string[]>(ready.length === 1 ? [ready[0].id] : []);
  const here = family.children.flatMap((child) => (child.state === "ready" ? [] : [{ ...child, note: NOTES[child.state] }]));
  const signingIn = useAction(signIn, { onSuccess: ({ code }) => onSignedIn(code) });

  return (
    <div className="page-enter grid grid-cols-1 gap-8">
      <h1 className="font-display text-5xl leading-none">{sent ? "Choose the children" : "Your children"}</h1>
      {here.length > 0 ? (
        <div className="grid gap-4">
          <ul className="divide-y rounded-2xl border-2">
            {here.map((child) => (
              <li key={child.id} className="flex min-h-18 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3">
                <span className="min-w-0">
                  <span className="block text-xl font-semibold break-words">{child.firstName}</span>
                  <span className="block text-muted-foreground">{child.className}</span>
                </span>
                <StatusDot tone={child.state === "collected" ? "neutral" : "success"} label={child.note} />
              </li>
            ))}
          </ul>
          {here.some((child) => child.state !== "collected") ? (
            <p className="text-lg text-muted-foreground">
              To collect, use the pickup code. Only the person who signed the children in can collect them.
            </p>
          ) : null}
        </div>
      ) : null}
      {options.length > 0 ? (
        <div className="grid gap-4">
          {options.length > 1 ? (
            <SelectField
              label="Which service?"
              placeholder="Choose one"
              options={options.map((service) => ({ value: service.id, label: `${service.name}, ${service.startTime}` }))}
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.target.value);
                setChosen([]);
              }}
            />
          ) : null}
          <ChildPicker
            items={ready.map(({ id, firstName, className }) => ({ id, name: firstName, className, state: "ready" }))}
            chosen={chosen}
            onChange={setChosen}
          />
          <FormError message={signingIn.error} />
          <Button
            size="kiosk"
            disabled={chosen.length === 0 || !serviceId}
            loading={signingIn.pending}
            onClick={() => signingIn.run({ phone, serviceId, childIds: chosen, sent })}
          >
            {signingIn.pending ? "Signing in" : "Sign in"}
          </Button>
        </div>
      ) : null}
      {here.length === 0 && options.length === 0 ? (
        <p className="text-xl">There is nobody to sign in now. If that is not right, ask someone at the desk.</p>
      ) : null}
      <div className="grid grid-cols-1 gap-2">
        {onAddChild ? (
          <Button size="lg" variant="outline" onClick={onAddChild}>
            Add a child who is not registered
          </Button>
        ) : null}
        <Button size="lg" variant="ghost" onClick={onUseAnother}>
          Use another number
        </Button>
      </div>
    </div>
  );
}
