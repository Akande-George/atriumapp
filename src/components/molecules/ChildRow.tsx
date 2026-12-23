import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AgeBadge } from "@/components/atoms/AgeBadge";
import { ClassTag } from "@/components/atoms/ClassTag";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ClassGroup } from "@/lib/class-groups";

type ChildRowProps = {
  name: string;
  initials: string;
  photoUrl?: string;
  ageYears: number;
  className: string;
  classGroup: ClassGroup;
  hasCareAlert?: boolean;
  note?: ReactNode;
  action?: ReactNode;
};

export function ChildRow({
  name,
  initials,
  photoUrl,
  ageYears,
  className,
  classGroup,
  hasCareAlert = false,
  note,
  action,
}: ChildRowProps) {
  return (
    <div className="flex min-h-16 items-center gap-3 py-2">
      <Avatar size="lg">
        {photoUrl ? <AvatarImage src={photoUrl} alt="" /> : null}
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        {/* Names wrap and are never cut short, because two children can share a first name. */}
        <p className="flex items-center gap-1.5 leading-snug font-medium">
          <span className="min-w-0 break-words">{name}</span>
          {hasCareAlert ? (
            <span className="shrink-0 text-destructive">
              <TriangleAlertIcon aria-hidden className="size-4" />
              <span className="sr-only">Has allergies or care notes</span>
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <ClassTag name={className} group={classGroup} />
          <AgeBadge years={ageYears} />
          {note}
        </p>
      </div>
      {action}
    </div>
  );
}
