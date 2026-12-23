import { joinClassNames } from "@/lib/class-names";
import { addDays } from "@/lib/dates";
import type { Id, Service, ServicePost } from "@/types";
import { todayAt } from "./access";
import type { Transaction } from "./store";
import type { Rows } from "./tables";

/** One person's rows at one service. */
export type DutyAt = { service: Service; posts: ServicePost[] };

export const postsOf = (rows: Rows, serviceId: Id): ServicePost[] =>
  rows.service_posts.filter((item) => item.serviceId === serviceId).sort((a, b) => a.position - b.position);

export function postName(rows: Rows, post: ServicePost): string {
  if (post.kind !== "class") return post.name;
  const classes = rows.classes.filter((item) => post.classIds.includes(item.id)).sort((a, b) => a.position - b.position);
  return joinClassNames(classes.map((item) => item.name));
}

/** Everything this person does at the service. The class comes first, then the order on the schedule. */
export function postsFor(rows: Rows, serviceId: Id, workerId: Id): ServicePost[] {
  const ids = new Set(rows.service_duties.filter((item) => item.serviceId === serviceId && item.workerId === workerId).map((item) => item.postId));
  return postsOf(rows, serviceId)
    .filter((item) => ids.has(item.id))
    .sort((a, b) => Number(b.kind === "class") - Number(a.kind === "class"));
}

export const placeAt = (rows: Rows, serviceId: Id, workerId: Id): string | null =>
  postsFor(rows, serviceId, workerId)
    .map((post) => postName(rows, post))
    .join(", ") || null;

export const classIdsOf = (posts: ServicePost[]): Id[] => [...new Set(posts.flatMap((post) => post.classIds))];

const blockOfClass = (rows: Rows, campusId: Id, classId: Id | undefined): Id | null =>
  rows.campus_class_blocks.find((item) => item.campusId === campusId && item.classId === classId)?.blockId ?? null;

export const blockOfPost = (rows: Rows, post: ServicePost): Id | null =>
  post.kind === "class" ? blockOfClass(rows, post.campusId, post.classIds[0]) : post.blockId;

/** Which block someone is counted in: their class's, or the one their other row belongs to. */
export const blockAt = (rows: Rows, serviceId: Id, workerId: Id): Id | null =>
  postsFor(rows, serviceId, workerId).map((post) => blockOfPost(rows, post)).find((id) => id !== null) ?? null;

export const workerOf = (rows: Rows, staffId: Id) => rows.workers.find((item) => item.staffId === staffId);

/** This account's duties at services that are still open, soonest first. */
export function openDuties(rows: Rows, staffId: Id): DutyAt[] {
  const worker = workerOf(rows, staffId);
  if (worker?.status !== "active") return [];
  return rows.services
    .filter((item) => item.campusId === worker.campusId && item.status === "open")
    .map((service) => ({ service, posts: postsFor(rows, service.id, worker.id) }))
    .filter(({ posts }) => posts.length > 0)
    .sort((a, b) => `${a.service.date}${a.service.startTime}`.localeCompare(`${b.service.date}${b.service.startTime}`));
}

/**
 * The duties that give access now: a class or the reception. A door manager or helper needs no child's record, so nothing opens for them.
 * They start on the day of the service and end when it closes.
 * The day after still counts, for a service that runs past midnight, but a service someone forgot to close does not stay open to people for weeks.
 */
export function activeDuties(rows: Rows, staffId: Id, campusId: Id, now: Date): DutyAt[] {
  const today = todayAt(rows, campusId, now);
  const opens = ({ posts }: DutyAt) => posts.some((post) => post.kind === "class" || post.kind === "reception");
  const active = openDuties(rows, staffId).filter(opens).filter(({ service }) => service.date <= today && service.date >= addDays(today, -1));
  return [...active.filter(({ service }) => service.date === today), ...active.filter(({ service }) => service.date !== today)];
}

/** A new service starts with the rows of the one before it, without the people. The first one gets a row for each class and the usual jobs. */
export function startSchedule(tx: Transaction, service: Service): ServicePost[] {
  const { rows } = tx;
  const { campusId, id: serviceId } = service;
  const inUse = new Set(rows.campus_class_blocks.filter((item) => item.campusId === campusId).map((item) => item.classId));
  const classes = rows.classes.filter((item) => inUse.has(item.id)).sort((a, b) => a.position - b.position);
  const blocks = rows.blocks.filter((item) => item.campusId === campusId && !item.archived).sort((a, b) => a.position - b.position);
  const before = rows.services
    .filter((item) => item.campusId === campusId && item.id !== serviceId && rows.service_posts.some((post) => post.serviceId === item.id))
    .sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`))[0];

  type Plan = Pick<ServicePost, "kind" | "name" | "classIds" | "blockId">;
  let plan: Plan[];
  if (before) {
    const kept = postsOf(rows, before.id)
      .map(({ kind, name, classIds, blockId }) => ({
        kind,
        name,
        classIds: classIds.filter((id) => inUse.has(id)),
        blockId: blocks.some((block) => block.id === blockId) ? blockId : null,
      }))
      .filter((item) => item.kind !== "class" || item.classIds.length > 0);
    const covered = new Set(kept.flatMap((item) => item.classIds));
    const added = classes.filter((item) => !covered.has(item.id)).map((item): Plan => ({ kind: "class", name: "", classIds: [item.id], blockId: null }));
    plan = [...kept, ...added];
  } else {
    plan = [
      ...classes.map((item): Plan => ({ kind: "class", name: "", classIds: [item.id], blockId: null })),
      ...blocks.map((block): Plan => ({ kind: "door", name: blocks.length > 1 ? `${block.name} door manager` : "Door manager", classIds: [], blockId: block.id })),
      { kind: "reception", name: "Reception", classIds: [], blockId: null },
      { kind: "other", name: "Assistance and restroom", classIds: [], blockId: null },
    ];
  }
  return plan.map((item, index) => tx.insert("service_posts", { ...item, campusId, serviceId, position: index + 1 }));
}
