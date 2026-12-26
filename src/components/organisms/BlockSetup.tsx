"use client";

import { useState } from "react";
import { ClassTag } from "@/components/atoms/ClassTag";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { Button } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";
import type { ClassGroup } from "@/lib/class-groups";
import type { StartingLayout } from "@/lib/starting-layouts";

export type BlockSetupActions = {
  applyLayout: ServerAction<{ layout: StartingLayout }>;
  addBlock: ServerAction<{ name: string }>;
  renameBlock: ServerAction<{ blockId: string; name: string }>;
  removeBlock: ServerAction<{ blockId: string }>;
  assignClass: ServerAction<{ classId: string; blockId: string }>;
  finish: ServerAction<Record<string, never>>;
};
type BlockSetupProps = {
  setupComplete: boolean;
  blocks: { id: string; name: string }[];
  classes: { id: string; name: string; group: ClassGroup; blockId: string | null }[];
  actions: BlockSetupActions;
};

export function BlockSetup({ setupComplete, blocks, classes, actions }: BlockSetupProps) {
  const [newName, setNewName] = useState("");
  const layout = useAction(actions.applyLayout);
  const add = useAction(actions.addBlock, { success: "Block added", onSuccess: () => setNewName("") });
  const rename = useAction(actions.renameBlock, { success: "Block renamed" });
  const remove = useAction(actions.removeBlock, { success: "Block removed" });
  const assign = useAction(actions.assignClass, { success: "Class moved" });
  const finish = useAction(actions.finish, { success: "Setup finished" });
  const unplaced = classes.filter((item) => !blocks.some((block) => block.id === item.blockId)).length;

  return (
    <div className="grid grid-cols-1 gap-10">
      {setupComplete ? null : (
        <section aria-labelledby="layout-heading" className="grid gap-3">
          <h2 id="layout-heading" className="text-lg font-semibold">
            Choose a starting layout
          </h2>
          <p className="text-sm text-muted-foreground">You can rename blocks and move classes afterwards.</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" loading={layout.running?.layout === "one"} disabled={layout.pending} onClick={() => layout.run({ layout: "one" })}>
              One block
            </Button>
            <Button variant="outline" loading={layout.running?.layout === "two"} disabled={layout.pending} onClick={() => layout.run({ layout: "two" })}>
              Two blocks
            </Button>
          </div>
          <FormError message={layout.error} />
        </section>
      )}

      <section aria-labelledby="blocks-heading" className="grid gap-3">
        <h2 id="blocks-heading" className="text-lg font-semibold">
          Blocks
        </h2>
        <FormError message={rename.error ?? remove.error} />
        {blocks.length > 0 ? (
          <ul className="divide-y rounded-xl border">
            {blocks.map((block) => {
              const count = classes.filter((item) => item.blockId === block.id).length;
              return (
                <li key={block.id} className="p-4">
                  <form
                    key={block.name}
                    onSubmit={(event) => {
                      event.preventDefault();
                      rename.run({ blockId: block.id, name: String(new FormData(event.currentTarget).get("name")) });
                    }}
                  >
                    <TextField
                      label="Block name"
                      name="name"
                      defaultValue={block.name}
                      maxLength={40}
                      description={count === 1 ? "1 class" : `${count} classes`}
                      action={
                        <>
                          <Button
                            type="submit"
                            variant="outline"
                            loading={rename.running?.blockId === block.id}
                            disabled={rename.pending}
                            aria-label={`Save the name of ${block.name}`}
                          >
                            Save name
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            loading={remove.running?.blockId === block.id}
                            disabled={remove.pending}
                            onClick={() => remove.run({ blockId: block.id })}
                            aria-label={`Remove ${block.name}`}
                          >
                            Remove
                          </Button>
                        </>
                      }
                    />
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No blocks yet. Choose a starting layout, or add your own.</p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            add.run({ name: newName });
          }}
        >
          <TextField
            label="New block name"
            value={newName}
            maxLength={40}
            onChange={(event) => setNewName(event.target.value)}
            action={
              <Button type="submit" variant="secondary" loading={add.pending}>
                Add block
              </Button>
            }
          />
        </form>
        <FormError message={add.error} />
      </section>

      {blocks.length > 0 ? (
        <section aria-labelledby="classes-heading" className="grid gap-3">
          <h2 id="classes-heading" className="text-lg font-semibold">
            Which block is each class in?
          </h2>
          <FormError message={assign.error} />
          <ul className="divide-y rounded-xl border">
            {classes.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <ClassTag name={item.name} group={item.group} className="text-sm" />
                <div className="w-full sm:w-56">
                  <SelectField
                    label={`Block for ${item.name}`}
                    hideLabel
                    placeholder={blocks.some((block) => block.id === item.blockId) ? undefined : "Choose a block"}
                    value={blocks.some((block) => block.id === item.blockId) ? (item.blockId ?? "") : ""}
                    disabled={assign.pending}
                    options={blocks.map((block) => ({ value: block.id, label: block.name }))}
                    onChange={(event) => event.target.value && assign.run({ classId: item.id, blockId: event.target.value })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {setupComplete ? null : (
        <section aria-label="Finish setup" className="grid gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {unplaced === 0 ? "Every class has a block." : `${unplaced} ${unplaced === 1 ? "class needs" : "classes need"} a block before you can finish.`}
          </p>
          <FormError message={finish.error} />
          <Button className="w-fit" disabled={unplaced > 0} loading={finish.pending} onClick={() => finish.run({})}>
            Finish setup
          </Button>
        </section>
      )}
    </div>
  );
}
