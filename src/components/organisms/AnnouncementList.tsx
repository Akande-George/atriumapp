"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusDot, type StatusTone } from "@/components/atoms/StatusDot";
import { FilterSelect } from "@/components/molecules/FilterSelect";
import { FormDialog } from "@/components/molecules/FormDialog";
import { FormError } from "@/components/molecules/FormError";
import { NoticeCard } from "@/components/molecules/NoticeCard";
import { Pager } from "@/components/molecules/Pager";
import { ShareText } from "@/components/molecules/ShareText";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";
import { formatDate } from "@/lib/dates";
import { ANNOUNCEMENT_STATUS_LABELS } from "@/lib/labels";
import type { AnnouncementStatus } from "@/types";

type AnnouncementEntry = {
  id: string;
  title: string;
  message: string;
  imageFileId: string | null;
  pinned: boolean;
  publishOn: string;
  expiresOn: string | null;
  status: AnnouncementStatus;
  audienceLabel: string;
  /** Null for an announcement that belongs to one campus. */
  sentTo: string | null;
  canEdit: boolean;
};
type AnnouncementListProps = { items: AnnouncementEntry[]; archive: ServerAction<{ id: string }> };

const TONES: Record<AnnouncementStatus, StatusTone> = { draft: "neutral", scheduled: "info", published: "success", expired: "warning" };

export function AnnouncementList({ items, archive }: AnnouncementListProps) {
  const [status, setStatus] = useState("");
  const [archiving, setArchiving] = useState<AnnouncementEntry | null>(null);
  const { run, pending, error } = useAction(archive, { success: "Announcement archived", onSuccess: () => setArchiving(null) });
  const found = items.filter((item) => !status || item.status === status);
  const { shown, pager } = usePages(found, status);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex">
        <FilterSelect
          label="Show"
          placeholder="All"
          options={Object.entries(ANNOUNCEMENT_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        />
      </div>
      {shown.length === 0 ? <p className="py-10 text-center text-muted-foreground">No announcements match.</p> : null}
      {shown.map((item) => (
        <NoticeCard
          key={item.id}
          title={item.title}
          message={item.message}
          pinned={item.pinned}
          imageUrl={item.imageFileId ? `/files/${item.imageFileId}` : undefined}
          note={
            <>
              <StatusDot tone={TONES[item.status]} label={ANNOUNCEMENT_STATUS_LABELS[item.status]} />
              <span>For {item.audienceLabel}</span>
              {item.sentTo ? <span>{item.sentTo}</span> : null}
              <span>
                {formatDate(item.publishOn)}
                {item.expiresOn ? ` to ${formatDate(item.expiresOn)}` : ""}
              </span>
            </>
          }
          actions={
            <>
              <ShareText text={`${item.title}\n\n${item.message}`} label={item.title} />
              {item.canEdit ? (
                <>
                  <Button asChild variant="outline">
                    <Link href={`/announcements/${item.id}/edit`} aria-label={`Edit ${item.title}`}>
                      Edit
                    </Link>
                  </Button>
                  <Button variant="ghost" onClick={() => setArchiving(item)} aria-label={`Archive ${item.title}`}>
                    Archive
                  </Button>
                </>
              ) : null}
            </>
          }
        />
      ))}
      <Pager {...pager} />
      <FormDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        title="Archive this announcement?"
        description="Nobody will see it any more, and it leaves this list."
      >
        <FormError message={error} />
        <Button disabled={pending} onClick={() => archiving && run({ id: archiving.id })}>
          {pending ? "Archiving" : "Archive announcement"}
        </Button>
      </FormDialog>
    </div>
  );
}
