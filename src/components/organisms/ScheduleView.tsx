import { DetailList } from "@/components/molecules/DetailList";
import { PageSection } from "@/components/molecules/PageSection";

type ScheduleViewProps = {
  details: { team: string | null; arrivalTime: string | null; dressCode: string | null; note: string | null };
  rows: { postId: string; name: string; people: { workerId: string; name: string }[] }[];
};

/** The schedule as the whole team reads it. The first person in a row leads it. */
export function ScheduleView({ details, rows }: ScheduleViewProps) {
  const known = [
    { label: "Team", value: details.team },
    { label: "Resumption time", value: details.arrivalTime },
    { label: "Dress code", value: details.dressCode },
    { label: "Note", value: details.note },
  ].filter((item) => item.value);
  return (
    <>
      {known.length > 0 ? <DetailList items={known} /> : null}
      <PageSection title="Who serves where" description="The first name in each row leads.">
        <dl className="divide-y rounded-xl border">
          {rows.map((row) => (
            <div key={row.postId} className="grid gap-1 px-4 py-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
              <dt className="font-medium break-words">{row.name}</dt>
              <dd className="break-words">
                {row.people.length === 0 ? (
                  <span className="text-muted-foreground">Nobody yet</span>
                ) : (
                  row.people.map((person, index) => (
                    <span key={person.workerId} className={index === 0 && row.people.length > 1 ? "font-semibold" : undefined}>
                      {person.name}
                      {index < row.people.length - 1 ? ", " : ""}
                    </span>
                  ))
                )}
              </dd>
            </div>
          ))}
        </dl>
      </PageSection>
    </>
  );
}
