"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

const WHOLE_CHURCH = "church";

export type LoginAccount = { staffId: string; campusId: string | null; roleLabel: string; scope: string };
type DemoLoginProps = {
  campuses: { id: string; name: string }[];
  accounts: LoginAccount[];
  signIn: ServerAction<{ staffId: string }>;
};

export function DemoLogin({ campuses, accounts, signIn }: DemoLoginProps) {
  const [place, setPlace] = useState(WHOLE_CHURCH);
  const { run, pending, error } = useAction(signIn);
  const shown = accounts.filter((account) => (account.campusId ?? WHOLE_CHURCH) === place);
  return (
    <div className="grid grid-cols-1 gap-6">
      <SelectField
        label="Campus"
        value={place}
        onChange={(event) => setPlace(event.target.value)}
        options={[
          { value: WHOLE_CHURCH, label: "All campuses" },
          ...campuses.map(({ id, name }) => ({ value: id, label: name })),
        ]}
      />
      <div className="grid gap-2">
        <h2 className="text-sm font-medium">Sign in as</h2>
        <ul className="divide-y rounded-xl border">
          {shown.map((account) => (
            <li key={account.staffId}>
              <button
                type="button"
                disabled={pending}
                onClick={() => run({ staffId: account.staffId })}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60"
              >
                <span className="flex-1">
                  <span className="block font-medium">{account.roleLabel}</span>
                  {account.scope ? <span className="block text-sm text-muted-foreground">{account.scope}</span> : null}
                </span>
                <ChevronRightIcon aria-hidden className="size-5 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <FormError message={error} />
    </div>
  );
}
