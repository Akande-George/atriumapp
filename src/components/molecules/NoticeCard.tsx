import { PinIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type NoticeCardProps = {
  title: string;
  message: string;
  imageUrl?: string;
  pinned: boolean;
  /** Shown above the title, for example the date. */
  note?: ReactNode;
  actions?: ReactNode;
};

export function NoticeCard({ title, message, imageUrl, pinned, note, actions }: NoticeCardProps) {
  return (
    <article className={cn("grid grid-cols-1 gap-3 rounded-xl border bg-card p-4", pinned && "border-primary")}>
      {note || pinned ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {pinned ? (
            <span className="flex items-center gap-1 font-medium text-foreground">
              <PinIcon aria-hidden className="size-4" />
              Pinned
            </span>
          ) : null}
          {note}
        </div>
      ) : null}
      <h3 className="text-lg leading-snug font-semibold break-words">{title}</h3>
      {imageUrl ? (
        <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
          {/* The picture comes from a checked route, so Next.js must not make public copies of it. */}
          <Image src={imageUrl} alt={`Picture for ${title}`} fill unoptimized className="object-contain" />
        </div>
      ) : null}
      <p className="break-words whitespace-pre-line">{message}</p>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </article>
  );
}
