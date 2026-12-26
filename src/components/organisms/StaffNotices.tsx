"use client";

import { StatusDot } from "@/components/atoms/StatusDot";
import { FormError } from "@/components/molecules/FormError";
import { NoticeCard } from "@/components/molecules/NoticeCard";
import { Pager } from "@/components/molecules/Pager";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { usePages } from "@/hooks/use-pages";
import type { ServerAction } from "@/lib/action-result";
import { formatDate } from "@/lib/dates";

type StaffNotice = {
  id: string;
  title: string;
  message: string;
  imageFileId: string | null;
  pinned: boolean;
  publishOn: string;
  isRead: boolean;
};
type StaffNoticesProps = { items: StaffNotice[]; markRead: ServerAction<{ id: string }> };

export function StaffNotices({ items, markRead }: StaffNoticesProps) {
  const { run, pending, running, error } = useAction(markRead);
  const { shown, pager } = usePages(items);
  return (
    <div className="grid grid-cols-1 gap-3">
      <FormError message={error} />
      {shown.map((item) => (
        <NoticeCard
          key={item.id}
          title={item.title}
          message={item.message}
          pinned={item.pinned}
          imageUrl={item.imageFileId ? `/files/${item.imageFileId}` : undefined}
          note={
            <>
              <span>{formatDate(item.publishOn)}</span>
              <StatusDot tone={item.isRead ? "neutral" : "info"} label={item.isRead ? "Read" : "New"} />
            </>
          }
          actions={
            item.isRead ? undefined : (
              <Button
                variant="outline"
                loading={running?.id === item.id}
                disabled={pending}
                onClick={() => run({ id: item.id })}
                aria-label={`Mark ${item.title} as read`}
              >
                Mark as read
              </Button>
            )
          }
        />
      ))}
      <Pager {...pager} />
    </div>
  );
}
