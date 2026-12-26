"use client";

import { DownloadIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormError } from "@/components/molecules/FormError";
import { PageSection } from "@/components/molecules/PageSection";
import { PagedItems } from "@/components/molecules/PagedItems";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import { downloadText } from "@/lib/browser-files";
import { toCsv } from "@/lib/csv";
import type { ImportColumn, ImportPreview } from "@/lib/import-columns";

type ImportFileProps = {
  columns: readonly ImportColumn[];
  /** The name of the empty file to fill in. */
  fileName: string;
  /** What a row holds, such as "child" and "children". */
  one: string;
  many: string;
  intro: string;
  /** How to fill in the columns. Shown after the ones that are needed. */
  hint: string;
  doneHref: string;
  preview: ServerAction<{ csv: string }, ImportPreview>;
  importRows: ServerAction<{ csv: string }, number>;
};

/** Checks a CSV file of people first, and saves only the good rows when asked. */
export function ImportFile({ columns, fileName, one, many, intro, hint, doneHref, preview, importRows }: ImportFileProps) {
  const router = useRouter();
  const inputId = useId();
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<ImportPreview | null>(null);
  const check = useAction(preview, { onSuccess: setResult });
  const save = useAction(importRows, { success: `${many[0].toUpperCase()}${many.slice(1)} imported`, onSuccess: () => router.push(doneHref) });
  const problems = result?.rows.filter((row) => row.problem) ?? [];
  const ready = result?.rows.filter((row) => !row.problem) ?? [];

  async function choose(file: File | undefined) {
    if (!file) return;
    setResult(null);
    const text = await file.text();
    setCsv(text);
    check.run({ csv: text });
  }

  return (
    <div className="grid grid-cols-1 gap-10">
      <PageSection
        title="1. Prepare the file"
        description={intro}
        action={
          <Button variant="outline" onClick={() => downloadText(toCsv([columns.map((column) => column.title)]), fileName)}>
            <DownloadIcon aria-hidden />
            Download empty file
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          These columns are needed: {columns.filter((column) => column.required).map((column) => column.title).join(", ")}. {hint}
        </p>
      </PageSection>

      <PageSection title="2. Check the file" description="Nothing is saved yet.">
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium focus-within:ring-3 focus-within:ring-ring hover:bg-muted"
        >
          {check.pending ? <Spinner aria-hidden /> : null}
          {check.pending ? "Checking" : "Choose a CSV file"}
          <input
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={check.pending || save.pending}
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        <FormError message={check.error} />
        {problems.length > 0 ? (
          <div className="grid grid-cols-1 gap-2">
            <h3 className="font-medium text-destructive">
              {problems.length} {problems.length === 1 ? "row" : "rows"} will be left out
            </h3>
            <PagedItems className="divide-y rounded-xl border">
              {problems.map((row) => (
                <li key={row.line} className="p-4">
                  <p className="font-medium">
                    Row {row.line}: {row.name}
                  </p>
                  <p className="text-sm">{row.problem}</p>
                </li>
              ))}
            </PagedItems>
          </div>
        ) : null}
        {ready.length > 0 ? (
          <div className="grid grid-cols-1 gap-2">
            <h3 className="font-medium">
              {ready.length} {ready.length === 1 ? `${one} is` : `${many} are`} ready
            </h3>
            <PagedItems className="divide-y rounded-xl border">
              {ready.map((row) => (
                <li key={row.line} className="px-4 py-3">
                  <p>{row.name}</p>
                  {row.note ? <p className="text-sm text-muted-foreground">{row.note}</p> : null}
                </li>
              ))}
            </PagedItems>
          </div>
        ) : null}
      </PageSection>

      {result ? (
        <PageSection title="3. Import">
          <FormError message={save.error} />
          <Button className="w-fit" disabled={result.readyCount === 0} loading={save.pending} onClick={() => save.run({ csv })}>
            {save.pending ? "Importing" : `Import ${result.readyCount} ${result.readyCount === 1 ? one : many}`}
          </Button>
        </PageSection>
      ) : null}
    </div>
  );
}
