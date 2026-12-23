import Form from "next/form";
import { SelectField, type SelectOption } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";

type ReportFiltersProps = {
  /** The page that shows the result. */
  action: string;
  from: string;
  to: string;
  /** Kept when the dates change. */
  view?: string;
  blockId?: string | null;
  classId?: string | null;
  /** Left out, or empty, when there is nothing to choose between. */
  blocks?: SelectOption[];
  classes?: SelectOption[];
};

export function ReportFilters({ action, from, to, view, blockId, classId, blocks = [], classes = [] }: ReportFiltersProps) {
  return (
    <Form action={action} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5 print:hidden">
      {view ? <input type="hidden" name="view" value={view} /> : null}
      <TextField label="From" name="from" type="date" defaultValue={from} required />
      <TextField label="To" name="to" type="date" defaultValue={to} required />
      {blocks.length > 0 ? <SelectField label="Block" name="block" placeholder="All blocks" options={blocks} defaultValue={blockId ?? ""} /> : null}
      {classes.length > 0 ? <SelectField label="Class" name="class" placeholder="All classes" options={classes} defaultValue={classId ?? ""} /> : null}
      <Button type="submit" variant="outline">
        Show
      </Button>
    </Form>
  );
}
