"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { AttendanceMenu } from "@/components/molecules/AttendanceMenu";
import { AttendanceToggle } from "@/components/molecules/AttendanceToggle";
import { ChildRow } from "@/components/molecules/ChildRow";
import { FormDialog } from "@/components/molecules/FormDialog";
import { PageSection } from "@/components/molecules/PageSection";
import { FilterSelect } from "@/components/molecules/FilterSelect";
import { Pager } from "@/components/molecules/Pager";
import { SearchField } from "@/components/molecules/SearchField";
import { AttendanceCounts } from "@/components/organisms/AttendanceCounts";
import { CorrectionForm } from "@/components/organisms/CorrectionForm";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { usePages } from "@/hooks/use-pages";
import { useRegister } from "@/hooks/use-register";
import type { ServerAction } from "@/lib/action-result";
import type { CountedChild } from "@/lib/attendance";
import type { ClassGroup } from "@/lib/class-groups";
import { ATTENDANCE_LABELS, ATTENDANCE_TONES } from "@/lib/labels";
import type { ChildAttendanceStatus } from "@/types";

export type RegisterEntry = CountedChild & {
  childId: string;
  name: string;
  initials: string;
  photoFileId: string | null;
  ageYears: number;
  className: string;
  classGroup: ClassGroup;
  hasCareAlert: boolean;
  signIn: "in" | "out" | null;
};
export type RegisterData = {
  rows: RegisterEntry[];
  others: CountedChild[];
  waiting: number;
  classes: { id: string; name: string; group: ClassGroup; blockId: string }[];
  blocks: { id: string; name: string }[];
};
type Correction = { serviceId: string; childId: string; status: ChildAttendanceStatus; reason: string };
type AttendanceRegisterProps = {
  serviceId: string;
  isOpen: boolean;
  register: RegisterData;
  mark: ServerAction<{ serviceId: string; childId: string; status: ChildAttendanceStatus | null }>;
  load: ServerAction<{ id: string }, RegisterData>;
  /** Only for people who may correct a closed service. */
  correct?: ServerAction<Correction>;
};

const MENU = [
  { value: "absent", label: "Mark absent" },
  { value: "excused", label: "Mark excused" },
] as const;

export function AttendanceRegister({ serviceId, isOpen, register: initial, mark, load, correct }: AttendanceRegisterProps) {
  const { register, rows, taps, unsaved, send } = useRegister<RegisterData, ChildAttendanceStatus | null>({
    initial,
    live: isOpen,
    idOf: (row) => row.childId,
    apply: (row, status) => ({ ...row, status, signIn: status === "present" ? (row.signIn ?? "in") : null }),
    mark: (childId, status) => mark({ serviceId, childId, status }),
    load: () => load({ id: serviceId }),
  });
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [show, setShow] = useState("");
  const [correcting, setCorrecting] = useState<RegisterEntry | null>(null);
  const { classes, blocks, others } = register;

  const term = search.trim().toLowerCase();
  const found = rows.filter(
    (row) =>
      (!term || row.name.toLowerCase().includes(term)) &&
      (!classId || row.classId === classId) &&
      (!show || (show === "unmarked" ? row.status === null : row.status === show)),
  );
  const { shown, pager } = usePages(found, `${term} ${classId} ${show}`);
  const counted = [...rows, ...others];
  const statuses = Object.entries(ATTENDANCE_LABELS).map(([value, label]) => ({ value, label }));

  return (
    <div className="grid grid-cols-1 gap-8">
      {register.waiting > 0 ? (
        <Link
          href={`/services/${serviceId}/pickup`}
          className="flex min-h-14 items-center justify-between gap-4 rounded-xl border-2 border-primary bg-accent px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <span role="status" className="font-medium">
            {register.waiting === 1 ? "1 child is" : `${register.waiting} children are`} waiting to be collected
          </span>
          <span className="font-medium underline underline-offset-4">Open pickup</span>
        </Link>
      ) : null}
      <AttendanceCounts attendance={counted} classes={classes} blocks={blocks} part="totals" />

      <PageSection title="Register" description={isOpen ? "Each tap is saved straight away." : undefined}>
        {unsaved > 0 ? (
          <Alert variant="destructive">
            <AlertTitle>{unsaved === 1 ? "1 mark is not saved" : `${unsaved} marks are not saved`}</AlertTitle>
            <AlertDescription>Keep this page open. Tap &quot;Try again&quot; on each one, or wait for the connection to come back.{pager.pageCount > 1 ? " They may be on another page of this list." : ""}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <SearchField label="Search the register" placeholder="Search by name" value={search} onValueChange={setSearch} />
          {classes.length > 1 ? (
            <FilterSelect
              label="Class"
              placeholder="All classes"
              options={classes.map((item) => ({ value: item.id, label: item.name }))}
              value={classId}
              onChange={(event) => setClassId(event.target.value)}
            />
          ) : null}
          <FilterSelect
            label="Show"
            placeholder="Everyone"
            options={isOpen ? [{ value: "unmarked", label: "Not marked" }, ...statuses] : statuses}
            value={show}
            onChange={(event) => setShow(event.target.value)}
          />
        </div>

        {shown.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">{rows.length === 0 ? "No children are on this register." : "No children match."}</p>
        ) : (
          <ul className="divide-y rounded-xl border px-3 sm:px-4">
            {shown.map((row) => {
              const tap = taps[row.childId];
              const collected = row.signIn === "out";
              return (
                <li key={row.childId}>
                  <ChildRow
                    name={row.name}
                    initials={row.initials}
                    photoUrl={row.photoFileId ? `/files/${row.photoFileId}` : undefined}
                    ageYears={row.ageYears}
                    className={row.className}
                    classGroup={row.classGroup}
                    hasCareAlert={row.hasCareAlert}
                    note={
                      <>
                        {row.isFirstTimer && row.status !== "absent" ? <StatusDot tone="info" label="First time" className="text-xs" /> : null}
                        {row.status && !(isOpen && row.status === "present") ? (
                          <StatusDot tone={ATTENDANCE_TONES[row.status]} label={ATTENDANCE_LABELS[row.status]} className="text-xs" />
                        ) : null}
                        {isOpen && collected ? <StatusDot tone="neutral" label="Collected" className="text-xs" /> : null}
                        {tap?.state === "failed" ? <span className="basis-full text-xs text-destructive">{tap.message}</span> : null}
                      </>
                    }
                    action={
                      isOpen ? (
                        <div className="flex shrink-0 items-center">
                          <AttendanceToggle
                            personName={row.name}
                            present={row.status === "present"}
                            saveState={tap?.state ?? "idle"}
                            disabled={collected || tap?.state === "saving"}
                            onMarkPresent={() => void send(row.childId, "present")}
                            onUndo={() => void send(row.childId, null)}
                            onRetry={() => void send(row.childId, row.status)}
                          />
                          <AttendanceMenu
                            personName={row.name}
                            status={row.status}
                            options={MENU}
                            disabled={collected || tap?.state === "saving"}
                            onChange={(status) => void send(row.childId, status)}
                          />
                        </div>
                      ) : correct ? (
                        <Button variant="ghost" onClick={() => setCorrecting(row)} aria-label={`Correct ${row.name}`}>
                          Correct
                        </Button>
                      ) : undefined
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
        <Pager {...pager} />
        {others.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            {others.length === 1 ? "1 child has" : `${others.length} children have`} since moved to another class or campus. They are counted but not
            listed.
          </p>
        ) : null}
      </PageSection>

      <PageSection title={blocks.length > 1 ? "By class and block" : "By class"}>
        <AttendanceCounts attendance={counted} classes={classes} blocks={blocks} part="breakdown" />
      </PageSection>

      {correct ? (
        <FormDialog
          open={correcting !== null}
          onClose={() => setCorrecting(null)}
          title={correcting ? `Correct ${correcting.name}` : ""}
          description="This service is closed, so the change and your reason are recorded."
        >
          {correcting ? (
            <CorrectionForm
              labels={ATTENDANCE_LABELS}
              current={correcting.status}
              correct={({ status, reason }) =>
                correct({ serviceId, childId: correcting.childId, status: status as ChildAttendanceStatus, reason })
              }
              onSaved={() => setCorrecting(null)}
            />
          ) : null}
        </FormDialog>
      ) : null}
    </div>
  );
}
