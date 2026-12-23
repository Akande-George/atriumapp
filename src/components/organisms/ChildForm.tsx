"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormError } from "@/components/molecules/FormError";
import { PageSection } from "@/components/molecules/PageSection";
import { SelectField } from "@/components/molecules/SelectField";
import { TextAreaField } from "@/components/molecules/TextAreaField";
import { TextField } from "@/components/molecules/TextField";
import { FamilyPicker, type FamilyOption } from "@/components/organisms/FamilyPicker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { newChildSchema, type NewChildOutput, type NewChildValues } from "@/features/children/schemas";
import { useAction } from "@/hooks/use-action";
import type { ActionResult, ServerAction } from "@/lib/action-result";
import { suggestClass } from "@/lib/class-ages";
import { isRealDate } from "@/lib/dates";

type SaveResult = { saved: true; id: string; visible: boolean } | { saved: false; matches: { kind: string; familyId: string | null; description: string }[] };
type Submission = { child: NewChildValues; duplicatesConfirmed: boolean };

const EMPTY: NewChildValues = {
  firstName: "",
  lastName: "",
  otherName: "",
  preferredName: "",
  gender: "",
  dateOfBirth: "",
  homeAddress: "",
  school: "",
  dateJoined: "",
  allergies: "",
  medicalNotes: "",
  specialNeeds: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  doNotReleaseTo: "",
  classId: "",
  classReason: "",
  familyId: null,
  parentName: "",
  relationship: "",
  phone: "",
  dataConsent: false,
  photoConsent: "",
  consentGivenBy: "",
};

type ChildFormProps = {
  /** Quick asks only what a first-timer needs. Edit leaves out family, class and consent, which have their own controls. */
  mode: "quick" | "full" | "edit";
  today: string;
  countryCode: string;
  classes: { id: string; name: string; fromAge: number; upToAge: number }[];
  initial?: Partial<NewChildValues>;
  save: (input: Submission) => Promise<ActionResult<SaveResult>>;
  searchFamilies: ServerAction<{ query: string }, FamilyOption[]>;
};

export function ChildForm({ mode, today, countryCode, classes, initial, save, searchFamilies }: ChildFormProps) {
  const router = useRouter();
  const [family, setFamily] = useState<{ id: string; label: string } | null>(null);
  const [findingFamily, setFindingFamily] = useState(false);
  const [duplicates, setDuplicates] = useState<Extract<SaveResult, { saved: false }>["matches"]>([]);
  const { run, pending, error } = useAction(save, {
    onSuccess: (result) => {
      if (!result.saved) return setDuplicates(result.matches);
      router.push(result.visible ? `/children/${result.id}` : "/children");
    },
  });
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<NewChildValues, unknown, NewChildOutput>({
    resolver: zodResolver(newChildSchema),
    defaultValues: { ...EMPTY, dateJoined: today, ...initial },
  });
  const [dateOfBirth, classId] = useWatch({ control, name: ["dateOfBirth", "classId"] });
  const suggested = isRealDate(dateOfBirth) && dateOfBirth <= today ? suggestClass(classes, dateOfBirth, today) : undefined;
  const isNew = mode !== "edit";
  const isFull = mode !== "quick";

  const submit = (duplicatesConfirmed: boolean) =>
    handleSubmit((child) => {
      setDuplicates([]);
      run({ child, duplicatesConfirmed });
    });
  function joinFamily(id: string, label: string) {
    setFamily({ id, label });
    setValue("familyId", id);
    setFindingFamily(false);
    setDuplicates([]);
  }

  return (
    <form noValidate onSubmit={submit(false)} className="grid max-w-2xl grid-cols-1 gap-10">
      <PageSection title="Child">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="First name" autoComplete="off" error={errors.firstName?.message} {...register("firstName")} />
          <TextField label="Last name" autoComplete="off" error={errors.lastName?.message} {...register("lastName")} />
          {isFull ? (
            <>
              <TextField label="Other name" autoComplete="off" error={errors.otherName?.message} {...register("otherName")} />
              <TextField label="Preferred name" autoComplete="off" error={errors.preferredName?.message} {...register("preferredName")} />
              <SelectField
                label="Gender"
                placeholder="Not given"
                options={[
                  { value: "female", label: "Girl" },
                  { value: "male", label: "Boy" },
                ]}
                error={errors.gender?.message}
                {...register("gender")}
              />
            </>
          ) : null}
          <TextField
            label="Date of birth"
            type="date"
            max={today}
            description={suggested ? `Suggested class: ${suggested.name}` : undefined}
            error={errors.dateOfBirth?.message}
            {...register("dateOfBirth")}
          />
          {isFull ? (
            <>
              <TextField label="School (optional)" autoComplete="off" error={errors.school?.message} {...register("school")} />
              <TextField label="Date joined" type="date" max={today} error={errors.dateJoined?.message} {...register("dateJoined")} />
              <div className="sm:col-span-2">
                <TextField label="Home address" autoComplete="off" error={errors.homeAddress?.message} {...register("homeAddress")} />
              </div>
            </>
          ) : null}
          {mode === "full" ? (
            <>
              <SelectField
                label="Class"
                placeholder={suggested ? `${suggested.name} (suggested)` : "Suggested by age"}
                options={classes.filter((item) => item.id !== suggested?.id).map((item) => ({ value: item.id, label: item.name }))}
                {...register("classId")}
              />
              {classId ? (
                <TextField label="Reason for this class" autoComplete="off" error={errors.classReason?.message} {...register("classReason")} />
              ) : null}
            </>
          ) : null}
        </div>
      </PageSection>

      {isNew ? (
        <PageSection title="Family">
          {family ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
              <p>
                Joining the family of <strong>{family.label}</strong>
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFamily(null);
                  setValue("familyId", null);
                }}
              >
                Use a new family
              </Button>
            </div>
          ) : findingFamily ? (
            <>
              <FamilyPicker countryCode={countryCode} search={searchFamilies} onPick={(option) => joinFamily(option.id, option.guardianName)} />
              <Button type="button" variant="ghost" className="w-fit" onClick={() => setFindingFamily(false)}>
                Enter a new parent instead
              </Button>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField label="Parent name" autoComplete="off" error={errors.parentName?.message} {...register("parentName")} />
                <TextField label="Parent phone" type="tel" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
                {isFull ? (
                  <TextField
                    label="Relationship"
                    placeholder="For example, mother"
                    autoComplete="off"
                    error={errors.relationship?.message}
                    {...register("relationship")}
                  />
                ) : null}
              </div>
              <Button type="button" variant="outline" className="w-fit" onClick={() => setFindingFamily(true)}>
                Find a family that is already here
              </Button>
            </>
          )}
        </PageSection>
      ) : null}

      {isFull ? (
        <PageSection title="Care" description="Only people who look after this child can open these notes.">
          <TextAreaField label="Allergies" error={errors.allergies?.message} {...register("allergies")} />
          <TextAreaField label="Medical notes" error={errors.medicalNotes?.message} {...register("medicalNotes")} />
          <TextAreaField label="Special needs" error={errors.specialNeeds?.message} {...register("specialNeeds")} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Emergency contact name"
              autoComplete="off"
              error={errors.emergencyContactName?.message}
              {...register("emergencyContactName")}
            />
            <TextField
              label="Emergency contact phone"
              type="tel"
              autoComplete="off"
              error={errors.emergencyContactPhone?.message}
              {...register("emergencyContactPhone")}
            />
          </div>
          <TextAreaField
            label="Do not release to"
            description="Shown as a strong warning at pickup."
            error={errors.doNotReleaseTo?.message}
            {...register("doNotReleaseTo")}
          />
        </PageSection>
      ) : null}

      {isNew ? (
        <PageSection title="Consent">
          <div>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" {...register("dataConsent")} />
              The parent agrees that the church may keep their child&apos;s details
            </label>
            {errors.dataConsent ? <FieldError>{errors.dataConsent.message}</FieldError> : null}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {isFull ? (
              <SelectField
                label="May we use photos of this child?"
                placeholder="Not asked yet"
                options={[
                  { value: "yes", label: "Yes" },
                  { value: "no", label: "No" },
                ]}
                {...register("photoConsent")}
              />
            ) : null}
            {family ? (
              <TextField label="Who gave consent?" autoComplete="off" error={errors.consentGivenBy?.message} {...register("consentGivenBy")} />
            ) : null}
          </div>
        </PageSection>
      ) : null}

      <div className="grid grid-cols-1 gap-4">
        {duplicates.length > 0 ? (
          <Alert>
            <AlertTitle>This child or family may already be here</AlertTitle>
            <AlertDescription>
              <ul className="grid gap-3">
                {duplicates.map((match) => (
                  <li key={`${match.kind}-${match.familyId}`} className="grid gap-2">
                    {match.description}
                    {match.familyId ? (
                      <Button type="button" variant="outline" className="w-fit" onClick={() => joinFamily(match.familyId!, "this family")}>
                        Add to this family
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Button type="button" variant="ghost" className="mt-2 w-fit" onClick={submit(true)}>
                Save as a new record anyway
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full sm:w-fit" disabled={pending}>
          {pending ? "Saving" : isNew ? "Register child" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
