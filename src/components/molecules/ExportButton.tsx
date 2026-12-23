"use client";

import { DownloadIcon } from "lucide-react";
import { FormError } from "@/components/molecules/FormError";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { downloadText } from "@/lib/browser-files";

type ExportButtonProps<Input> = { input: Input; fileName: string; exportCsv: ServerAction<Input, string> };

export function ExportButton<Input>({ input, fileName, exportCsv }: ExportButtonProps<Input>) {
  const { run, pending, error } = useAction(exportCsv, { onSuccess: (csv) => downloadText(csv, fileName) });
  return (
    <div className="grid gap-2 print:hidden">
      <Button variant="outline" disabled={pending} onClick={() => run(input)}>
        <DownloadIcon aria-hidden />
        {pending ? "Preparing" : "Export CSV"}
      </Button>
      <FormError message={error} />
    </div>
  );
}
