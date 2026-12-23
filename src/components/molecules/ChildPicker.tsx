export type PickableChild = { id: string; name: string; className: string; state: "ready" | "signed_in" | "collected" };
type ChildPickerProps = { items: PickableChild[]; chosen: string[]; onChange: (chosen: string[]) => void };

const NOTES = { ready: null, signed_in: "Already signed in", collected: "Already collected" };

/** Large rows, for a kiosk or the desk. A child can be signed in only once for each service. */
export function ChildPicker({ items, chosen, onChange }: ChildPickerProps) {
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-medium">Who is here today?</legend>
      <div className="grid gap-3">
        {items.map((child) => (
          <label
            key={child.id}
            className="flex min-h-18 cursor-pointer items-center gap-4 rounded-2xl border-2 px-5 py-3 has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring has-disabled:cursor-default has-disabled:bg-muted"
          >
            <input
              type="checkbox"
              className="size-7 shrink-0 accent-primary"
              disabled={child.state !== "ready"}
              checked={chosen.includes(child.id)}
              onChange={(event) => onChange(event.target.checked ? [...chosen, child.id] : chosen.filter((id) => id !== child.id))}
            />
            <span className="min-w-0">
              <span className="block text-xl font-semibold break-words">{child.name}</span>
              <span className="block text-muted-foreground">{[child.className, NOTES[child.state]].filter(Boolean).join(". ")}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
