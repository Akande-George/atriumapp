"use client";

import { useState } from "react";
import { SelectField } from "@/components/molecules/SelectField";
import { ClassReportForm } from "@/components/organisms/ClassReportForm";
import { PhoneNumberForm } from "@/components/organisms/PhoneNumberForm";
import { Button } from "@/components/ui/button";
import type { ClassReportValues } from "@/features/class-reports/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

type LinkWorker = { id: string; name: string; duties: string[]; classIds: string[] };
type ClassReportLinkHomeProps = {
  /** The service, written out. */
  serviceText: string;
  classes: { id: string; name: string; present: number; isWritten: boolean }[];
  find: ServerAction<{ phone: string }, LinkWorker[]>;
  submit: ServerAction<{ phone: string; workerId: string; classId: string; texts: ClassReportValues }, { saved: true }>;
};

const EMPTY: ClassReportValues = { lesson: "", response: "", observations: "", challenges: "", suggestions: "", itemsToReplace: "" };
const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);

/** Opened from the link for one service. The phone number shows the worker their duties, then they write a class's report. */
export function ClassReportLinkHome({ serviceText, classes, find, submit }: ClassReportLinkHomeProps) {
  const [phone, setPhone] = useState("");
  const [people, setPeople] = useState<LinkWorker[]>([]);
  const [workerId, setWorkerId] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [savedClass, setSavedClass] = useState<string | null>(null);
  const lookup = useAction(find, {
    onSuccess: (found) => {
      setPeople(found);
      setWorkerId(found.length === 1 ? found[0].id : "");
      setChosen(null);
    },
  });
  const startAgain = () => {
    setPeople([]);
    setSavedClass(null);
    setPhone("");
  };

  if (people.length === 0) {
    return (
      <PhoneNumberForm
        title="Class report"
        intro={`${serviceText}. Enter your phone number to see your duties and write your report.`}
        phone={phone}
        onPhoneChange={setPhone}
        onSubmit={() => lookup.run({ phone })}
        pending={lookup.pending}
        error={lookup.error}
      />
    );
  }

  const unwritten = classes.filter((item) => !item.isWritten);
  if (savedClass) {
    return (
      <div className="page-enter grid gap-6">
        <h1 className="font-display text-5xl leading-none">Report sent</h1>
        <p role="status" className="text-xl">
          Thank you. The report for {savedClass} is saved.
        </p>
        {unwritten.length > 0 ? (
          <Button size="kiosk" onClick={() => setSavedClass(null)}>
            Write for another class
          </Button>
        ) : null}
        <Button size="kiosk" variant="outline" onClick={startAgain}>
          Use another number
        </Button>
      </div>
    );
  }

  const worker = people.find((item) => item.id === workerId);
  const mine = classes.filter((item) => worker?.classIds.includes(item.id));
  const mineWritten = mine.filter((item) => item.isWritten);
  // Starts on their own class. They can choose another, because people swap on the day.
  const classId = chosen ?? mine.find((item) => !item.isWritten)?.id ?? "";
  const schoolClass = classes.find((item) => item.id === classId);
  return (
    <div className="page-enter grid grid-cols-1 gap-8">
      <div className="grid gap-4">
        <h1 className="font-display text-5xl leading-none break-words">{worker ? worker.name : "Who are you?"}</h1>
        <p className="text-muted-foreground">{serviceText}</p>
        {people.length > 1 ? (
          <SelectField
            label="Your name"
            placeholder="Choose one"
            options={people.map(({ id, name }) => ({ value: id, label: name }))}
            value={workerId}
            onChange={(event) => {
              setWorkerId(event.target.value);
              setChosen(null);
            }}
          />
        ) : null}
        {worker ? (
          <p role="status" className="rounded-xl border p-4 text-lg">
            {worker.duties.length > 0
              ? `You are on the schedule: ${list(worker.duties)}.`
              : "You are not on the schedule for this service. You can still write a report if you served in a class."}
          </p>
        ) : null}
        {mineWritten.length > 0 ? (
          <p>
            {list(mineWritten.map((item) => item.name))} {mineWritten.length === 1 ? "has a report" : "have reports"} already. Sign in to change{" "}
            {mineWritten.length === 1 ? "it" : "them"}.
          </p>
        ) : null}
        {worker && unwritten.length > 0 ? (
          <SelectField
            label="Class"
            placeholder="Choose one"
            options={classes.filter((item) => !item.isWritten || item.id === classId).map(({ id, name }) => ({ value: id, label: name }))}
            value={classId}
            onChange={(event) => setChosen(event.target.value)}
          />
        ) : null}
        {unwritten.length === 0 ? <p>Every class has a report for this service.</p> : null}
        {schoolClass ? (
          <p className="text-muted-foreground">{schoolClass.present === 1 ? "1 child is marked present." : `${schoolClass.present} children are marked present.`}</p>
        ) : null}
      </div>
      {worker && schoolClass ? (
        <ClassReportForm
          classId={schoolClass.id}
          initial={EMPTY}
          save={({ texts }) => submit({ phone, workerId: worker.id, classId: schoolClass.id, texts })}
          onSaved={() => {
            setChosen(null);
            setSavedClass(schoolClass.name);
          }}
        />
      ) : null}
      <Button variant="ghost" size="lg" onClick={startAgain}>
        Use another number
      </Button>
    </div>
  );
}
