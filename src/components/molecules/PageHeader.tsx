import type { ReactNode } from "react";

type PageHeaderProps = { title: string; description?: ReactNode; action?: ReactNode };

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="grid gap-3 lg:gap-5">
      {/* On a wide screen this fills the top of the panel, and its line runs the full width. */}
      <div className="flex flex-wrap items-center justify-between gap-4 lg:-mx-8 lg:-mt-8 lg:min-h-22 lg:border-b lg:px-8 lg:py-5 print:m-0 print:min-h-0 print:border-0 print:p-0">
        <h1 className="min-w-0 font-display text-3xl leading-none break-words">{title}</h1>
        {action}
      </div>
      {description ? <p className="text-muted-foreground">{description}</p> : null}
    </header>
  );
}
