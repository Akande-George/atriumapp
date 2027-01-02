"use client";

import { useRef, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { TextField } from "@/components/molecules/TextField";
import { WorkerForm } from "@/components/organisms/WorkerForm";
import { Button } from "@/components/ui/button";
import type { WorkerValues } from "@/features/workers/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { canSearch } from "@/lib/names";

type LinkName = { id: string; name: string; isFilled: boolean };
type WorkerDetailsHomeProps = {
  find: ServerAction<{ typed: string }, LinkName[]>;
  submit: ServerAction<{ workerId: string | null; worker: WorkerValues }, { saved: true }>;
};

const WAIT_MS = 400;
const EMPTY: WorkerValues = { fullName: "", roleTitle: "", phone: "", email: "", birthDay: "", birthMonth: "", birthYear: "", dateJoined: "" };

/** Opened from the link for workers. They find their own name, then fill in their details. Nothing we hold is shown, only names. */
export function WorkerDetailsHome({ find, submit }: WorkerDetailsHomeProps) {
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<LinkName[] | null>(null);
  /** An id of null means a name that is not on the list. */
  const [chosen, setChosen] = useState<{ id: string | null; name: string } | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const search = useAction(find, { onSuccess: setFound });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const look = (name: string, wait: number) => {
    clearTimeout(timer.current);
    if (canSearch(name)) timer.current = setTimeout(() => search.run({ typed: name }), wait);
  };
  const startAgain = () => {
    setTyped("");
    setFound(null);
    setChosen(null);
    setIsSaved(false);
  };

  if (isSaved) {
    return (
      <div className="page-enter grid gap-6">
        <h1 className="font-display text-5xl leading-none">Thank you</h1>
        <p role="status" className="text-xl">
          Your details are saved. Ask a leader if something needs to change.
        </p>
        <Button size="kiosk" variant="outline" onClick={startAgain}>
          Fill in for another person
        </Button>
      </div>
    );
  }

  if (chosen) {
    return (
      <div className="page-enter grid grid-cols-1 gap-8">
        <div>
          <h1 className="font-display text-5xl leading-none break-words">Your details</h1>
          <p className="mt-4 text-xl text-muted-foreground">
            {chosen.id ? `You chose ${chosen.name}. Correct the name below if it is not written well.` : "We will add you to the list of workers."}
          </p>
        </div>
        <WorkerForm isOwn initial={{ ...EMPTY, fullName: chosen.name }} save={(worker) => submit({ workerId: chosen.id, worker })} onSaved={() => setIsSaved(true)} />
        <Button variant="ghost" size="lg" onClick={startAgain}>
          This is not me, go back
        </Button>
      </div>
    );
  }

  const names = canSearch(typed) ? found : null;
  return (
    <form
      className="page-enter grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        look(typed, 0);
      }}
    >
      <div>
        <h1 className="font-display text-5xl leading-none">Workers&apos; details</h1>
        <p className="mt-4 text-xl text-muted-foreground">Type your name, choose it from the list, then fill in your details.</p>
      </div>
      <TextField
        label="Your name"
        description="Your first name or surname is enough"
        autoComplete="off"
        maxLength={80}
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
          look(event.target.value, WAIT_MS);
        }}
        className="h-16 text-2xl md:text-2xl"
      />
      <FormError message={search.error} />
      <p role="status" className="text-muted-foreground">
        {!names ? "" : names.length === 0 ? "No name on the list matches." : "Choose your name."}
      </p>
      {names && names.length > 0 ? (
        <ul className="grid gap-3">
          {names.map(({ id, name, isFilled }) => (
            <li key={id}>
              {isFilled ? (
                <p className="rounded-xl border p-4 break-words">
                  {name}
                  <span className="block text-sm text-muted-foreground">Filled in already. Ask a leader to change it.</span>
                </p>
              ) : (
                <Button type="button" size="kiosk" variant="outline" className="h-auto min-h-16 w-full justify-start py-3 text-left whitespace-normal" onClick={() => setChosen({ id, name })}>
                  {name}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {names ? (
        <Button type="button" variant="ghost" size="lg" onClick={() => setChosen({ id: null, name: typed.trim() })}>
          My name is not on the list
        </Button>
      ) : null}
    </form>
  );
}
