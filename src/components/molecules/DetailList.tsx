import type { ReactNode } from "react";

type DetailListProps = { items: { label: string; value: ReactNode }[] };

/** Labels with their answers. Anything not filled in says so. */
export function DetailList({ items }: DetailListProps) {
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {items.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words whitespace-pre-line">{value || <span className="text-muted-foreground">Not given</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
