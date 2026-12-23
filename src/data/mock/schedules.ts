import type { PostInput, Schedule, ScheduleDetails, ScheduleRepository } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, campusOf } from "@/lib/permissions";
import { POST_KINDS, type Actor, type Id, type Service, type ServicePost } from "@/types";
import { campusRow, coversClass, isInCampus } from "./access";
import { audit } from "./audit";
import { activeDuties, blockAt, openDuties, placeAt, postName, postsFor, postsOf, workerOf } from "./schedule-rules";
import { findService } from "./services";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";
import { expectedAt, findWorker } from "./workers";

const CLOSED_SHOWN = 8;
const NO_DETAILS: ScheduleDetails = { team: null, arrivalTime: null, dressCode: null, note: null };

/**
 * Coordinators plan the classes and doors of their own blocks, and jobs that belong to no block.
 * Reception opens every family in the campus, which is more than a coordinator can open, so only an admin gives it.
 */
function mayChange(actor: Actor, { kind, classIds, blockId }: Pick<ServicePost, "kind" | "classIds" | "blockId">): boolean {
  if (kind === "class") return classIds.every((id) => coversClass(actor, id));
  if (kind === "reception") return actor.role !== "coordinator";
  return actor.role !== "coordinator" || blockId === null || actor.blockIds.includes(blockId);
}

/** A schedule names workers only, so it is not limited to someone's own duty as a register is. */
function findScheduled(rows: Rows, actor: Actor, serviceId: Id): Service {
  const service = rows.services.find((item) => item.id === serviceId);
  if (!service || !isInCampus(actor, service)) throw notFoundError();
  return service;
}

const peopleIn = (rows: Rows, postId: Id) => rows.service_duties.filter((item) => item.postId === postId).sort((a, b) => a.position - b.position);

function describe(rows: Rows, actor: Actor, service: Service): Schedule {
  const { id, name, date, startTime, status } = service;
  const campus = campusRow(rows, service.campusId);
  const { team, arrivalTime, dressCode, note } = rows.service_schedules.find((item) => item.serviceId === id) ?? NO_DETAILS;
  return {
    service: { id, name, date, startTime, status },
    campusName: campus.name,
    timezone: campus.timezone,
    details: { team, arrivalTime, dressCode, note },
    rows: postsOf(rows, id).map((post) => ({
      postId: post.id,
      kind: post.kind,
      name: postName(rows, post),
      classIds: post.classIds,
      blockId: post.blockId,
      people: peopleIn(rows, post.id).map(({ workerId }) => ({ workerId, name: rows.workers.find((item) => item.id === workerId)?.fullName ?? "" })),
      canChange: service.status === "open" && mayChange(actor, post),
    })),
  };
}

export function createScheduleRepository(store: MockStore): ScheduleRepository {
  function openService(rows: Rows, actor: Actor, serviceId: Id): Service {
    const service = findService(rows, actor, serviceId);
    if (service.status === "closed") throw new AppError("conflict", "This service is closed, so its schedule cannot change.");
    return service;
  }

  function changePost<Result>(actor: Actor, postId: Id, change: (tx: Transaction, post: ServicePost, service: Service) => Result): Promise<Result> {
    assertCan(actor, "workers.manage");
    return store.write(actor.staffId, (tx) => {
      const post = tx.rows.service_posts.find((item) => item.id === postId);
      if (!post) throw notFoundError();
      const service = openService(tx.rows, actor, post.serviceId);
      if (!mayChange(actor, post)) throw new AppError("forbidden", "Another coordinator or an admin plans this row.");
      return change(tx, post, service);
    });
  }

  /** What someone may open depends on this, so it is recorded like a change of role. It names the places, never the person. */
  function record(tx: Transaction, actor: Actor, service: Service, workerId: Id, before: string | null): void {
    const after = placeAt(tx.rows, service.id, workerId);
    if (before === after) return;
    const worker = tx.find("workers", workerId);
    audit(tx, actor, "staff.updated", {
      campusId: service.campusId,
      entityId: worker.staffId ?? worker.id,
      detail: `Duty on ${service.date}, ${service.startTime}: ${before ?? "none"} to ${after ?? "none"}`,
    });
    // Someone marked before a change is counted in their new block.
    const mark = tx.rows.worker_attendance.find((item) => item.serviceId === service.id && item.workerId === workerId);
    if (mark && !after) throw new AppError("conflict", "Attendance is already marked for someone here. Clear that mark first.");
    if (mark) tx.update("worker_attendance", mark.id, { blockId: blockAt(tx.rows, service.id, workerId) });
  }

  function takeOff(tx: Transaction, actor: Actor, service: Service, postId: Id, workerId: Id): void {
    const duty = peopleIn(tx.rows, postId).find((item) => item.workerId === workerId);
    if (!duty) return;
    const before = placeAt(tx.rows, service.id, workerId);
    tx.remove("service_duties", duty.id);
    record(tx, actor, service, workerId, before);
  }

  function putOn(tx: Transaction, actor: Actor, service: Service, post: ServicePost, workerId: Id): void {
    const people = peopleIn(tx.rows, post.id);
    if (people.some((item) => item.workerId === workerId)) return;
    const others = postsFor(tx.rows, service.id, workerId);
    // The reception opens every family and a class opens one class, so one sign-in is never both at once.
    const clash = post.kind === "class" ? "reception" : post.kind === "reception" ? "class" : null;
    if (others.some((item) => item.kind === clash)) throw new AppError("invalid", "One person cannot be in a class and at reception at the same service.");
    const before = placeAt(tx.rows, service.id, workerId);
    tx.insert("service_duties", {
      campusId: service.campusId,
      serviceId: service.id,
      postId: post.id,
      workerId,
      position: (people.at(-1)?.position ?? 0) + 1,
    });
    record(tx, actor, service, workerId, before);
  }

  /** Checks the classes or block against the campus and against what this person looks after. */
  function checked(rows: Rows, actor: Actor, service: Service, input: PostInput): PostInput {
    if (input.kind === "class") {
      const inUse = new Set(rows.campus_class_blocks.filter((item) => item.campusId === service.campusId).map((item) => item.classId));
      const classIds = [...new Set(input.classIds)];
      if (classIds.length === 0) throw new AppError("invalid", "Choose at least one class.");
      if (classIds.some((id) => !inUse.has(id)) || !mayChange(actor, { ...input, classIds })) throw new AppError("invalid", "Choose classes from the list.");
      return { kind: "class", name: "", classIds, blockId: null };
    }
    if (!input.name.trim()) throw new AppError("invalid", "Enter a name for this row.");
    const known = !input.blockId || rows.blocks.some((item) => item.id === input.blockId && item.campusId === service.campusId && !item.archived);
    if (input.kind === "reception" && !mayChange(actor, input)) throw new AppError("forbidden", "Only an admin can plan reception.");
    if (!known || !mayChange(actor, input)) throw new AppError("invalid", "Choose a block from the list.");
    return { kind: input.kind, name: input.name.trim(), classIds: [], blockId: input.blockId };
  }

  return {
    async list(actor) {
      assertCan(actor, "staffArea.view");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        const me = workerOf(rows, actor.staffId);
        const byTime = (a: Service, b: Service) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`);
        const all = rows.services.filter((item) => item.campusId === campusId).sort(byTime);
        const closed = all.filter((item) => item.status === "closed" && rows.service_duties.some((duty) => duty.serviceId === item.id));
        return [...all.filter((item) => item.status === "open"), ...closed.slice(-CLOSED_SHOWN).reverse()].map(({ id, name, date, startTime, status }) => ({
          id,
          name,
          date,
          startTime,
          status,
          team: rows.service_schedules.find((item) => item.serviceId === id)?.team ?? null,
          people: new Set(rows.service_duties.filter((item) => item.serviceId === id).map((item) => item.workerId)).size,
          mine: me ? placeAt(rows, id, me.id) : null,
        }));
      });
    },

    async get(actor, serviceId) {
      assertCan(actor, "staffArea.view");
      return store.read((rows) => describe(rows, actor, findScheduled(rows, actor, serviceId)));
    },

    async plan(actor, serviceId) {
      assertCan(actor, "workers.manage");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        const inUse = new Set(rows.campus_class_blocks.filter((item) => item.campusId === service.campusId).map((item) => item.classId));
        const pick = ({ id, name }: { id: Id; name: string }) => ({ id, name });
        return {
          ...describe(rows, actor, service),
          workers: rows.workers
            .filter((item) => item.campusId === service.campusId && expectedAt(item, service))
            .map((item) => ({ workerId: item.id, name: item.fullName, hasAccount: item.staffId !== null, place: placeAt(rows, serviceId, item.id) }))
            .sort((a, b) => a.name.localeCompare(b.name)),
          kinds: POST_KINDS.filter((kind) => kind !== "reception" || actor.role !== "coordinator"),
          classes: rows.classes
            .filter((item) => inUse.has(item.id) && coversClass(actor, item.id))
            .sort((a, b) => a.position - b.position)
            .map(pick),
          blocks: rows.blocks
            .filter((item) => item.campusId === service.campusId && !item.archived && (actor.role !== "coordinator" || actor.blockIds.includes(item.id)))
            .sort((a, b) => a.position - b.position)
            .map(pick),
        };
      });
    },

    async saveDetails(actor, serviceId, details) {
      assertCan(actor, "workers.manage");
      await store.write(actor.staffId, (tx) => {
        const service = openService(tx.rows, actor, serviceId);
        const saved = tx.rows.service_schedules.find((item) => item.serviceId === serviceId);
        if (saved) tx.update("service_schedules", saved.id, details);
        else tx.insert("service_schedules", { campusId: service.campusId, serviceId, ...details });
      });
    },

    async savePost(actor, serviceId, postId, input) {
      const apply = (tx: Transaction, service: Service, current: ServicePost | null) => {
        const values = checked(tx.rows, actor, service, { ...input, kind: current?.kind ?? input.kind });
        const affected = new Set<Id>();
        const others = postsOf(tx.rows, service.id).filter((item) => item.id !== current?.id && item.classIds.some((id) => values.classIds.includes(id)));
        if (others.some((item) => !mayChange(actor, item))) throw new AppError("invalid", "One of those classes shares a row with another block.");
        const before = new Map(
          [current, ...others]
            .flatMap((item) => (item ? peopleIn(tx.rows, item.id) : []))
            .map(({ workerId }) => [workerId, placeAt(tx.rows, service.id, workerId)]),
        );
        for (const id of before.keys()) affected.add(id);

        const last = postsOf(tx.rows, service.id).at(-1)?.position ?? 0;
        const post = current
          ? tx.update("service_posts", current.id, values)
          : tx.insert("service_posts", { ...values, campusId: service.campusId, serviceId: service.id, position: others[0]?.position ?? last + 1 });
        for (const other of others) {
          const left = other.classIds.filter((id) => !values.classIds.includes(id));
          if (left.length > 0) {
            tx.update("service_posts", other.id, { classIds: left });
            continue;
          }
          // The whole row moved here, so its people come with it.
          for (const duty of peopleIn(tx.rows, other.id)) {
            const people = peopleIn(tx.rows, post.id);
            if (people.some((item) => item.workerId === duty.workerId)) tx.remove("service_duties", duty.id);
            else tx.update("service_duties", duty.id, { postId: post.id, position: (people.at(-1)?.position ?? 0) + 1 });
          }
          tx.remove("service_posts", other.id);
        }
        for (const id of affected) record(tx, actor, service, id, before.get(id) ?? null);
      };
      if (postId) {
        await changePost(actor, postId, (tx, post, service) => {
          if (service.id !== serviceId) throw notFoundError();
          apply(tx, service, post);
        });
        return;
      }
      assertCan(actor, "workers.manage");
      await store.write(actor.staffId, (tx) => apply(tx, openService(tx.rows, actor, serviceId), null));
    },

    async removePost(actor, postId) {
      await changePost(actor, postId, (tx, post, service) => {
        for (const { workerId } of peopleIn(tx.rows, postId)) takeOff(tx, actor, service, postId, workerId);
        tx.remove("service_posts", postId);
      });
    },

    async addPerson(actor, postId, workerId) {
      await changePost(actor, postId, (tx, post, service) => {
        const worker = findWorker(tx.rows, actor, workerId);
        if (worker.campusId !== service.campusId) throw notFoundError();
        if (!expectedAt(worker, service)) throw new AppError("invalid", "This worker is not active on that day.");
        putOn(tx, actor, service, post, workerId);
      });
    },

    async removePerson(actor, postId, workerId) {
      await changePost(actor, postId, (tx, _post, service) => takeOff(tx, actor, service, postId, workerId));
    },

    async makeLead(actor, postId, workerId) {
      await changePost(actor, postId, (tx) => {
        const people = peopleIn(tx.rows, postId);
        const lead = people.find((item) => item.workerId === workerId);
        if (!lead) throw notFoundError();
        [lead, ...people.filter((item) => item !== lead)].forEach((item, index) => tx.update("service_duties", item.id, { position: index + 1 }));
      });
    },

    async mine(actor) {
      assertCan(actor, "staffArea.view");
      return store.read((rows) => {
        if (!workerOf(rows, actor.staffId)) return null;
        const active = new Set(activeDuties(rows, actor.staffId, campusOf(actor), store.now()).map(({ service }) => service.id));
        return openDuties(rows, actor.staffId).map(({ posts, service }) => ({
          serviceId: service.id,
          serviceName: service.name,
          date: service.date,
          startTime: service.startTime,
          arrivalTime: rows.service_schedules.find((item) => item.serviceId === service.id)?.arrivalTime ?? null,
          place: posts.map((post) => postName(rows, post)).join(", "),
          opensNow: active.has(service.id),
          isCurrent: actor.dutyServiceId === service.id,
        }));
      });
    },
  };
}
