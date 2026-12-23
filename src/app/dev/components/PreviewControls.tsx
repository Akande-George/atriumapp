"use client";

import { useState } from "react";
import { AttendanceToggle } from "@/components/molecules/AttendanceToggle";
import { ChildRow } from "@/components/molecules/ChildRow";
import { PinInput } from "@/components/molecules/PinInput";
import { SearchField } from "@/components/molecules/SearchField";

export function PreviewControls() {
  const [search, setSearch] = useState("");
  const [pin, setPin] = useState("");
  const [present, setPresent] = useState(false);
  const [failed, setFailed] = useState(true);

  return (
    <div className="grid grid-cols-1 gap-6">
      <SearchField label="Search children" placeholder="Search by name" value={search} onValueChange={setSearch} />
      <PinInput label="Family PIN" value={pin} onValueChange={setPin} />
      <div className="divide-y rounded-xl border px-4">
        <ChildRow
          name="Testname Sample"
          initials="TS"
          ageYears={2}
          className="Sparkling Stars 2"
          classGroup="sparkling-stars"
          hasCareAlert
          action={
            <AttendanceToggle
              personName="Testname Sample"
              present={present}
              saveState={present ? "saved" : "idle"}
              onMarkPresent={() => setPresent(true)}
              onUndo={() => setPresent(false)}
              onRetry={() => undefined}
            />
          }
        />
        <ChildRow
          name="Example Placeholder"
          initials="EP"
          ageYears={9}
          className="Young Disciples 2"
          classGroup="young-disciples"
          action={
            <AttendanceToggle
              personName="Example Placeholder"
              present
              saveState={failed ? "failed" : "saved"}
              onMarkPresent={() => undefined}
              onUndo={() => setFailed(true)}
              onRetry={() => setFailed(false)}
            />
          }
        />
      </div>
    </div>
  );
}
