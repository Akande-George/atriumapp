"use client";

import { MessageCircleIcon } from "lucide-react";
import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { FormDialog } from "@/components/molecules/FormDialog";
import { PagedItems } from "@/components/molecules/PagedItems";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ClassGroup } from "@/lib/class-groups";
import { formatDate } from "@/lib/dates";
import { whatsappLink } from "@/lib/phone";

type BirthdayEntry = {
  kind: "child" | "worker";
  id: string;
  name: string;
  initials: string;
  photoFileId: string | null;
  place: string;
  classGroup: ClassGroup | null;
  date: string;
  turning: number | null;
  contact: { name: string; phone: string } | null;
};
type BirthdayListProps = {
  items: BirthdayEntry[];
  today: string;
  /** The starting words. The person can change them before WhatsApp opens. */
  message: string;
  emptyText: string;
};

export function BirthdayList({ items, today, message, emptyText }: BirthdayListProps) {
  const [wishing, setWishing] = useState<BirthdayEntry | null>(null);
  const [text, setText] = useState(message);
  if (items.length === 0) return <p className="text-muted-foreground">{emptyText}</p>;
  return (
    <>
      <PagedItems className="divide-y rounded-xl border px-4">
        {items.map((item) => (
          <li key={`${item.id}-${item.date}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <Avatar size="lg">
              {item.photoFileId ? <AvatarImage src={`/files/${item.photoFileId}`} alt="" /> : null}
              <AvatarFallback>{item.initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 basis-44">
              <p className="font-medium break-words">{item.name}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                {item.classGroup ? <ClassTag name={item.place} group={item.classGroup} /> : item.place}
                <span>
                  <span className={item.date === today ? "font-semibold text-foreground" : undefined}>
                    {item.date === today ? "Today" : formatDate(item.date, "day")}
                  </span>
                  {item.turning ? `, turning ${item.turning}` : ""}
                </span>
              </p>
            </div>
            {item.contact ? (
              <Button
                variant="outline"
                aria-label={`Send wishes for ${item.name}`}
                onClick={() => {
                  setText(message);
                  setWishing(item);
                }}
              >
                <MessageCircleIcon aria-hidden />
                Send wishes
              </Button>
            ) : null}
          </li>
        ))}
      </PagedItems>
      <FormDialog
        open={wishing !== null}
        onClose={() => setWishing(null)}
        title="Send birthday wishes"
        description={
          wishing?.contact
            ? `This opens WhatsApp for ${wishing.contact.name}${wishing.kind === "child" ? ", the parent" : ""}. You press send there.`
            : ""
        }
      >
        <TextAreaField label="Message" rows={4} maxLength={500} value={text} onChange={(event) => setText(event.target.value)} />
        {wishing?.contact ? (
          <Button asChild size="lg">
            <a href={whatsappLink(wishing.contact.phone, text)} target="_blank" rel="noreferrer" onClick={() => setWishing(null)}>
              <MessageCircleIcon aria-hidden />
              Open WhatsApp
            </a>
          </Button>
        ) : null}
      </FormDialog>
    </>
  );
}
