import type { ClassGroup } from "@/lib/class-groups";
import { cn } from "@/lib/utils";

const GROUP_COLOURS: Record<ClassGroup, string> = {
  "sparkling-stars": "bg-group-stars text-group-stars-ink",
  masterpiece: "bg-group-masterpiece text-group-masterpiece-ink",
  "young-disciples": "bg-group-disciples text-group-disciples-ink",
  "kings-and-priests": "bg-group-kings text-group-kings-ink",
};

type ClassTagProps = { name: string; group: ClassGroup; className?: string };

/** The class name always travels with its colour, so colour is never the only cue. */
export function ClassTag({ name, group, className }: ClassTagProps) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-md px-2 py-0.5 text-xs font-semibold",
        GROUP_COLOURS[group],
        className,
      )}
    >
      {name}
    </span>
  );
}
