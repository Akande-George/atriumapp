import { ChevronDownIcon } from "lucide-react";
import { useId, type ComponentProps } from "react";
import type { SelectOption } from "@/components/molecules/SelectField";

type FilterSelectProps = Omit<ComponentProps<"select">, "children" | "className" | "id"> & {
  label: string;
  options: SelectOption[];
  /** The choice that filters nothing. */
  placeholder: string;
};

/** A small filter for a list, with its label inside. Use SelectField in a form. */
export function FilterSelect({ label, options, placeholder, ...select }: FilterSelectProps) {
  const id = useId();
  return (
    <div className="relative flex h-11 max-w-full items-center rounded-full border border-input text-sm focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <label htmlFor={id} className="shrink-0 pl-4 text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        className="h-full min-w-0 cursor-pointer appearance-none truncate rounded-full bg-transparent pr-9 pl-2 text-base font-semibold outline-none md:text-sm"
        {...select}
      >
        {[{ value: "", label: placeholder }, ...options].map((option) => (
          <option key={option.value} value={option.value} className="bg-[Canvas] text-[CanvasText]">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon aria-hidden className="pointer-events-none absolute right-3 size-4 text-muted-foreground" />
    </div>
  );
}
