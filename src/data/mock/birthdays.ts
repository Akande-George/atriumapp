import type { Birthday, BirthdayRepository } from "@/data/contracts";
import { birthdayInYear } from "@/lib/dates";
import { assertCan, can, campusOf } from "@/lib/permissions";
import { canSeeChild, childName, primaryGuardian } from "./access";
import { describeChild } from "./children";
import type { MockStore } from "./store";
import { canSeeWorker, initialsOf } from "./workers";

export function createBirthdayRepository(store: MockStore): BirthdayRepository {
  return {
    async list(actor, from, to) {
      assertCan(actor, "staffArea.view");
      const campusId = campusOf(actor);
      const years = [...new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))])];
      const kept = (month: number, day: number) => years.map((year) => birthdayInYear(month, day, year)).filter((date) => date >= from && date <= to);

      return store.read((rows) => {
        const children = rows.children
          .filter((child) => child.campusId === campusId && child.status === "active" && canSeeChild(actor, child))
          .flatMap((child): Birthday[] => {
            const [birthYear, month, day] = child.dateOfBirth.split("-").map(Number);
            const { initials, className, classGroup } = describeChild(rows, child, store.now());
            const guardian = primaryGuardian(rows, child.familyId);
            return kept(month, day)
              .map((date) => ({ date, turning: Number(date.slice(0, 4)) - birthYear }))
              .filter(({ turning }) => turning > 0)
              .map(({ date, turning }) => ({
                kind: "child",
                id: child.id,
                name: childName(child),
                initials,
                photoFileId: child.photoFileId,
                place: className,
                classGroup,
                date,
                turning,
                contact: guardian ? { name: guardian.fullName, phone: guardian.whatsapp ?? guardian.phone } : null,
              }));
          });
        const workers = rows.workers
          .filter((worker) => worker.campusId === campusId && worker.status === "active" && worker.birthDay && worker.birthMonth)
          .flatMap((worker): Birthday[] => {
            // Colleagues see the day only. The age and phone number are for people who manage this worker.
            const manages = can(actor, "workers.manage") && canSeeWorker(rows, actor, worker);
            return kept(worker.birthMonth!, worker.birthDay!).map((date) => ({
              kind: "worker",
              id: worker.id,
              name: worker.fullName,
              initials: initialsOf(worker.fullName),
              photoFileId: worker.photoFileId,
              place: worker.roleTitle,
              classGroup: null,
              date,
              turning: manages && worker.birthYear ? Number(date.slice(0, 4)) - worker.birthYear : null,
              contact: manages ? { name: worker.fullName, phone: worker.phone } : null,
            }));
          });
        return [...children, ...workers].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
      });
    },
  };
}
