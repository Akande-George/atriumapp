import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionCardProps = {
  title: string;
  icon: LucideIcon;
  description?: string;
  action?: ReactNode;
  /** Fills both columns of the home page on a wide screen. */
  isWide?: boolean;
  children: ReactNode;
};

/** One part of the home page, in a card of its own. */
export function SectionCard({ title, icon: Icon, description, action, isWide = false, children }: SectionCardProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5", isWide && "xl:col-span-2")}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-ink">
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id={id} className="text-lg leading-snug font-semibold text-balance">
              {title}
            </h2>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
