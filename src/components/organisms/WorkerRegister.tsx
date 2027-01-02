"use client";

import { useState } from "react";
import { StatusDot } from "@/components/atoms/StatusDot";
import { AttendanceMenu } from "@/components/molecules/AttendanceMenu";
import { AttendanceToggle } from "@/components/molecules/AttendanceToggle";
import { FormDialog } from "@/components/molecules/FormDialog";
import { PageSection } from "@/components/molecules/PageSection";
import { FilterSelect } from "@/components/molecules/FilterSelect";
import { Pager } from "@/components/molecules/Pager";
import { SearchField } from "@/components/molecules/SearchField";
import { StatCard } from "@/components/molecules/StatCard";
import { CorrectionForm } from "@/components/organisms/CorrectionForm";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePages } from "@/hooks/use-pages";
import { useRegister } from "@/hooks/use-register";
import type { ServerAction } from "@/lib/action-result";
import { countWorkers } from "@/lib/attendance";
import { ATTENDANCE_TONES, WORKER_ATTENDANCE_LABELS } from "@/lib/labels";
import type { WorkerAttendanceStatus } from "@/types";

type Mark = { status: WorkerAttendanceStatus; arrivalTime?: string | null };
type Row = {
  workerId: string;
  name: string;
  initials: string;
  photoFileId: string | null;
  roleTitle: string;
  place: string | null;
  blockId: string | null;
  status: WorkerAttendanceStatus | null;
  arrivalTime: string | null;
};
type RegisterData = {
  rows: Row[];
  blocks: { id: string; name: string }[];
};
type WorkerRegisterProps = {
  serviceId: string;
  isOpen: boolean;
  /** Everyone may mark an open service. Only leaders may correct a closed one. */
  canChange: boolean;
  register: RegisterData;
  mark: ServerAction<{ serviceId: string; workerId: string; mark: Mark | null }, Mark | null>;
  load: ServerAction<{ id: string }, RegisterData>;
  correct: ServerAction<{ serviceId: string; workerId: string; status: WorkerAttendanceStatus; reason: string }>;
};

const MENU = [
  { value: "late", label: "Mark late" },
  { value: "absent", label: "Mark absent" },
  { value: "excused", label: "Mark excused" },
] as const;
const served = (status: WorkerAttendanceStatus | null) => status === "present" || status === "late";

export function WorkerRegister({ serviceId, isOpen, canChange, register: initial, mark, load, correct }: WorkerRegisterProps) {
  const { register, rows, taps, unsaved, send } = useRegister<RegisterData, Mark | null>({
    initial,
    live: isOpen,
    idOf: (row) => row.workerId,
    apply: (row, value) => ({ ...row, status: value?.status ?? null, arrivalTime: value ? (value.arrivalTime ?? row.arrivalTime) : null }),
    mark: (workerId, value) => mark({ serviceId, workerId, mark: value }),
    load: () => load({ id: serviceId }),
  });
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("");
  const [correcting, setCorrecting] = useState<Row | null>(null);
  const { blocks } = register;

  const term = search.trim().toLowerCase();
  const found = rows.filter(
    (row) =>
      (!term || row.name.toLowerCase().includes(term)) &&
      (!show || (show === "unmarked" ? row.status === null : show === "scheduled" ? row.place !== null : show === "served" ? served(row.status) : row.status === show)),
  );
  const { shown, pager } = usePages(found, `${term} ${show}`);
  // Someone who is not on the schedule was not expected, so they count only once they are marked.
  const counted = rows.filter((row) => row.place !== null || row.status !== null);
  const total = countWorkers(counted.map((row) => row.status));
  const statuses = Object.entries(WORKER_ATTENDANCE_LABELS).map(([value, label]) => ({ value, label }));

  return (
    <div className="grid grid-cols-1 gap-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Worker totals">
        <StatCard label="Served" value={total.served} note={total.notMarked > 0 ? `${total.notMarked} not marked` : undefined} />
        <StatCard label="Late" value={total.late} note="Included in served" />
        <StatCard label="Absent" value={total.absent} />
        <StatCard label="Excused" value={total.excused} />
      </div>

      <PageSection title="Workers" description={isOpen && canChange ? "Each tap is saved straight away, with the time now as the arrival time. Closing the service marks only people on the schedule absent." : undefined}>
        {unsaved > 0 ? (
          <Alert variant="destructive">
            <AlertTitle>{unsaved === 1 ? "1 mark is not saved" : `${unsaved} marks are not saved`}</AlertTitle>
            <AlertDescription>Keep this page open. Tap &quot;Try again&quot; on each one, or wait for the connection to come back.{pager.pageCount > 1 ? " They may be on another page of this list." : ""}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-3">
        <SearchField label="Search workers" placeholder="Search by name" value={search} onValueChange={setSearch} />
        <FilterSelect
          label="Show"
          placeholder="Everyone"
          options={[{ value: "scheduled", label: "On the schedule" }, { value: "served", label: "Served" }, ...(isOpen ? [{ value: "unmarked", label: "Not marked" }] : []), ...statuses]}
          value={show}
          onChange={(event) => setShow(event.target.value)}
        />
        </div>
        {shown.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">{rows.length === 0 ? isOpen ? "There are no active workers in this campus yet." : "No worker was marked at this service." : "No workers match."}</p>
        ) : (
          <ul className="divide-y rounded-xl border px-3 sm:px-4">
            {shown.map((row) => {
              const tap = taps[row.workerId];
              const saving = tap?.state === "saving";
              const change = (status: WorkerAttendanceStatus | null) => void send(row.workerId, status && { status });
              return (
                <li key={row.workerId} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <Avatar size="lg">
                    {row.photoFileId ? <AvatarImage src={`/files/${row.photoFileId}`} alt="" /> : null}
                    <AvatarFallback>{row.initials}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-medium break-words">{row.name}</p>
                    <p className="text-sm text-muted-foreground">{[row.roleTitle, row.place ?? "Not on the schedule"].filter(Boolean).join(", ")}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {row.status && !(isOpen && canChange && row.status === "present") ? (
                        <StatusDot tone={ATTENDANCE_TONES[row.status]} label={WORKER_ATTENDANCE_LABELS[row.status]} className="text-xs" />
                      ) : null}
                      {row.arrivalTime && !(isOpen && canChange) ? (
                        <span className="text-xs text-muted-foreground">Arrived {row.arrivalTime}</span>
                      ) : null}
                      {tap?.state === "failed" ? <span className="basis-full text-xs text-destructive">{tap.message}</span> : null}
                    </div>
                  </div>
                  {!canChange ? null : isOpen ? (
                    <div className="flex shrink-0 items-center">
                      <AttendanceToggle
                        personName={row.name}
                        present={served(row.status)}
                        saveState={tap?.state ?? "idle"}
                        disabled={saving}
                        onMarkPresent={() => change("present")}
                        onUndo={() => change(null)}
                        onRetry={() => void send(row.workerId, tap?.value ?? null)}
                      />
                      <AttendanceMenu personName={row.name} status={row.status} options={MENU} disabled={saving} onChange={change} />
                    </div>
                  ) : (
                    <Button variant="ghost" onClick={() => setCorrecting(row)} aria-label={`Correct ${row.name}`}>
                      Correct
                    </Button>
                  )}
                  {served(row.status) && isOpen && canChange ? (
                    <label className="flex basis-full items-center gap-2 pl-13 text-sm text-muted-foreground">
                      Arrived
                      <Input
                        // Starts again when the saved time changes.
                        key={row.arrivalTime}
                        type="time"
                        aria-label={`Arrival time for ${row.name}`}
                        className="w-32"
                        defaultValue={row.arrivalTime ?? ""}
                        disabled={saving}
                        onBlur={(event) => {
                          const { value } = event.target;
                          if (row.status && value && value !== row.arrivalTime) void send(row.workerId, { status: row.status, arrivalTime: value });
                        }}
                      />
                    </label>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <Pager {...pager} />
      </PageSection>

      {blocks.length > 1 ? (
        <PageSection title="By block">
          <div className="rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Block</TableHead>
                  <TableHead className="text-right">Served</TableHead>
                  <TableHead className="text-right">Late</TableHead>
                  <TableHead className="text-right">Absent</TableHead>
                  <TableHead className="text-right">Excused</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...blocks, ...(counted.some((row) => row.blockId === null) ? [{ id: null, name: "No block" }] : [])].map((block) => {
                  const count = countWorkers(counted.filter((row) => row.blockId === block.id).map((row) => row.status));
                  return (
                    <TableRow key={block.id ?? "none"}>
                      <TableCell>{block.name}</TableCell>
                      {[count.served, count.late, count.absent, count.excused].map((value, index) => (
                        <TableCell key={index} className="text-right tabular-nums">
                          {value}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </PageSection>
      ) : null}

      <FormDialog
        open={correcting !== null}
        onClose={() => setCorrecting(null)}
        title={correcting ? `Correct ${correcting.name}` : ""}
        description="This service is closed, so the change and your reason are recorded."
      >
        {correcting ? (
          <CorrectionForm
            labels={WORKER_ATTENDANCE_LABELS}
            current={correcting.status}
            correct={({ status, reason }) =>
              correct({ serviceId, workerId: correcting.workerId, status: status as WorkerAttendanceStatus, reason })
            }
            onSaved={() => setCorrecting(null)}
          />
        ) : null}
      </FormDialog>
    </div>
  );
}
