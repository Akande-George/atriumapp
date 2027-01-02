"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { SelectField } from "@/components/molecules/SelectField";
import { TextField } from "@/components/molecules/TextField";
import { JoinFamilyForm } from "@/components/organisms/JoinFamilyForm";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { isParent, familyRegistrationSchema, type FamilyRegistrationOutput, type FamilyRegistrationValues } from "@/features/kiosk/schemas";
import { useAction } from "@/hooks/use-action";
import type { ServerAction } from "@/lib/action-result";

/** Not saved when the other parent has registered some of the children. Those are named. */
export type RegisterFamily<Family> = ServerAction<FamilyRegistrationValues, { saved: true; family: Family } | { saved: false; childNames: string[] }>;

type FamilyRegisterFormProps<Family> = {
  phone: string;
  /** The number belongs to a family already. Only children can be added to it here, never people. */
  isKnown: boolean;
  today: string;
  /** Opened from the registration link, maybe at home. It is for parents and guardians only. */
  isFromLink?: boolean;
  register: RegisterFamily<Family>;
  onSaved: (family: Family) => void;
  onBack: () => void;
};

const CHILD = { firstName: "", lastName: "", dateOfBirth: "", gender: "" as const, allergies: "" };
const PERSON = { fullName: "", relationship: "", phone: "" };
const RELATIONS = [
  { value: "Mother", label: "Their mother" },
  { value: "Father", label: "Their father" },
  { value: "Guardian", label: "Their guardian" },
  { value: "pickup", label: "Someone the parent sent" },
];

/** For children nobody has registered yet. The parent, or the person with them, fills it in on their own phone. */
export function FamilyRegisterForm<Family>(props: FamilyRegisterFormProps<Family>) {
  const { phone, isKnown, isFromLink = false, today, register: save, onSaved, onBack } = props;
  const [registered, setRegistered] = useState<string[] | null>(null);
  const { run, pending, error } = useAction(save, {
    onSuccess: (result) => (result.saved ? onSaved(result.family) : setRegistered(result.childNames)),
  });
  const {
    register,
    control,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<FamilyRegistrationValues, unknown, FamilyRegistrationOutput>({
    resolver: zodResolver(familyRegistrationSchema),
    defaultValues: {
      phone,
      isKnown,
      name: "",
      relation: "",
      relationship: "",
      parentName: "",
      parentPhone: "",
      children: [CHILD],
      pickups: [],
      consent: false,
    },
  });
  const children = useFieldArray({ control, name: "children" });
  const pickups = useFieldArray({ control, name: "pickups" });
  const relation = useWatch({ control, name: "relation" });
  const isSent = relation === "pickup";

  if (registered) {
    return <JoinFamilyForm childNames={registered} values={getValues()} register={save} onSaved={onSaved} onBack={() => setRegistered(null)} />;
  }

  return (
    <form noValidate className="page-enter grid grid-cols-1 gap-8" onSubmit={handleSubmit(() => run(getValues()))}>
      <div>
        <h1 className="font-display text-5xl leading-none">{isKnown ? "Add a child" : "Tell us about your children"}</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          {isKnown
            ? "For a child who is not registered yet."
            : "This phone number is new to us. Fill this in once. Then you can sign your children in."}
        </p>
      </div>

      {children.fields.map((field, index) => {
        const problems = errors.children?.[index];
        return (
          <fieldset key={field.id} className="grid grid-cols-1 gap-4 rounded-xl border p-4">
            <legend className="px-1 text-lg font-semibold">{children.fields.length > 1 ? `Child ${index + 1}` : "Child"}</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="First name" autoComplete="off" error={problems?.firstName?.message} {...register(`children.${index}.firstName`)} />
              <TextField label="Last name" autoComplete="off" error={problems?.lastName?.message} {...register(`children.${index}.lastName`)} />
              <TextField
                label="Date of birth"
                type="date"
                max={today}
                error={problems?.dateOfBirth?.message}
                {...register(`children.${index}.dateOfBirth`)}
              />
              <SelectField
                label="Gender (optional)"
                placeholder="Not given"
                options={[
                  { value: "female", label: "Girl" },
                  { value: "male", label: "Boy" },
                ]}
                {...register(`children.${index}.gender`)}
              />
            </div>
            <TextField
              label="Allergies (optional)"
              autoComplete="off"
              error={problems?.allergies?.message}
              {...register(`children.${index}.allergies`)}
            />
            {children.fields.length > 1 ? (
              <Button type="button" variant="ghost" className="w-fit" onClick={() => children.remove(index)}>
                Remove child {index + 1}
              </Button>
            ) : null}
          </fieldset>
        );
      })}
      {children.fields.length < 8 ? (
        <Button type="button" size="lg" variant="outline" onClick={() => children.append(CHILD)}>
          <PlusIcon aria-hidden />
          Add another child
        </Button>
      ) : null}

      <fieldset className="grid grid-cols-1 gap-4 rounded-xl border p-4">
        <legend className="px-1 text-lg font-semibold">You</legend>
        <TextField label="Your full name" autoComplete="off" error={errors.name?.message} {...register("name")} />
        {isKnown ? null : (
          <SelectField
            label="Who are you to them?"
            placeholder="Choose one"
            options={isFromLink ? RELATIONS.filter((item) => item.value !== "pickup") : RELATIONS}
            error={errors.relation?.message}
            // Only a parent can name others, so any typed before changing the answer are dropped.
            {...register("relation", { onChange: (event) => !isParent(event.target.value) && pickups.replace([]) })}
          />
        )}
        {isSent ? (
          <>
            <TextField
              label="How do you know the family?"
              placeholder="For example, aunt or driver"
              autoComplete="off"
              error={errors.relationship?.message}
              {...register("relationship")}
            />
            <TextField label="Parent's full name" autoComplete="off" error={errors.parentName?.message} {...register("parentName")} />
            <TextField
              label="Parent's phone number"
              type="tel"
              autoComplete="off"
              description="The teacher may call them before the children leave."
              error={errors.parentPhone?.message}
              {...register("parentPhone")}
            />
          </>
        ) : null}
      </fieldset>

      {isKnown || !isParent(relation) ? null : (
        <div className="grid grid-cols-1 gap-4">
          <div>
            <h2 className="text-lg font-semibold">Who else may collect them? (optional)</h2>
            <p className="text-muted-foreground">Only add people you trust to take your children home.</p>
          </div>
          {pickups.fields.map((field, index) => {
            const problems = errors.pickups?.[index];
            return (
              <fieldset key={field.id} className="grid grid-cols-1 gap-4 rounded-xl border p-4">
                <legend className="px-1 font-semibold">Person {index + 1}</legend>
                <TextField label="Full name" autoComplete="off" error={problems?.fullName?.message} {...register(`pickups.${index}.fullName`)} />
                <TextField
                  label="Relationship to the children"
                  placeholder="For example, uncle"
                  autoComplete="off"
                  error={problems?.relationship?.message}
                  {...register(`pickups.${index}.relationship`)}
                />
                <TextField label="Phone number" type="tel" autoComplete="off" error={problems?.phone?.message} {...register(`pickups.${index}.phone`)} />
                <Button type="button" variant="ghost" className="w-fit" onClick={() => pickups.remove(index)}>
                  Remove person {index + 1}
                </Button>
              </fieldset>
            );
          })}
          {pickups.fields.length < 5 ? (
            <Button type="button" size="lg" variant="outline" onClick={() => pickups.append(PERSON)}>
              <PlusIcon aria-hidden />
              Add someone who may collect
            </Button>
          ) : null}
        </div>
      )}

      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-lg">
          <input type="checkbox" className="mt-1 size-5 shrink-0 accent-primary" {...register("consent")} />
          {isSent ? "The parent agrees that the church may keep these details" : "I agree that the church may keep these details"}
        </label>
        {errors.consent ? <FieldError>{errors.consent.message}</FieldError> : null}
      </div>
      <FormError message={error} />
      <Button type="submit" size="kiosk" loading={pending}>
        {pending ? "Saving" : "Save and continue"}
      </Button>
      <Button type="button" size="kiosk" variant="outline" onClick={onBack}>
        Use another number
      </Button>
    </form>
  );
}
