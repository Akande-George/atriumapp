"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { ShareText } from "@/components/molecules/ShareText";
import { Button } from "@/components/ui/button";

/** The address where parents register their own children. */
export function RegistrationLink({ address }: { address: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Link for parents
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Link for parents"
        description="Parents can register their own children here on any day. Nobody needs to open a service."
      >
        <p className="rounded-lg border p-4 text-sm break-all">{address}</p>
        <div className="flex flex-wrap gap-3">
          <ShareText text={address} label="the link for parents" />
        </div>
      </FormDialog>
    </>
  );
}
