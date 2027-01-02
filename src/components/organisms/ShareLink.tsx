"use client";

import { useState } from "react";
import { FormDialog } from "@/components/molecules/FormDialog";
import { ShareText } from "@/components/molecules/ShareText";
import { Button } from "@/components/ui/button";

type ShareLinkProps = { label: string; description: string; address: string };

/** Shows a public address, to copy or send. */
export function ShareLink({ label, description, address }: ShareLinkProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        description={description}
      >
        <p className="rounded-lg border p-4 text-sm break-all">{address}</p>
        <div className="flex flex-wrap gap-3">
          <ShareText text={address} label={`the ${label.toLowerCase()}`} />
        </div>
      </FormDialog>
    </>
  );
}
