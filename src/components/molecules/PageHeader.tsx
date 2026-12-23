import type { ReactNode } from "react";

type PageHeaderProps = { title: string; description?: ReactNode; action?: ReactNode };

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-4xl leading-none">{title}</h1>
        {description ? <p className="mt-2 text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </header>
  );
}
