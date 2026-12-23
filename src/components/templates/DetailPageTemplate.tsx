import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type DetailPageTemplateProps = {
  back: { href: string; label: string };
  title: string;
  media?: ReactNode;
  summary?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

export function DetailPageTemplate({ back, title, media, summary, action, children }: DetailPageTemplateProps) {
  return (
    <div className="grid grid-cols-1 gap-10">
      <header className="grid grid-cols-1 gap-4">
        <Link
          href={back.href}
          className="-ml-1 flex min-h-11 w-fit items-center gap-1 rounded-lg pr-2 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring print:hidden"
        >
          <ChevronLeftIcon aria-hidden className="size-4" />
          {back.label}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid min-w-0 gap-3">
            {media}
            <h1 className="font-display text-4xl leading-none break-words">{title}</h1>
            {summary}
          </div>
          {action}
        </div>
      </header>
      {children}
    </div>
  );
}
