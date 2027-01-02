import "server-only";
import type { WorkerLinkRepository } from "@/data/contracts";
import { addDays, isRealDate } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { canSearch, isSameName, nameMatches } from "@/lib/names";
import { assertCan, campusOf } from "@/lib/permissions";
import type { Campus, Id } from "@/types";
import { campusRow, todayAt } from "./access";
import { addTry, clientKey, triesUsed, writeCounted } from "./limits";
import { isSignedLink, signLink } from "./link-signature";
import type { DataStore } from "./store";
import { isConfigured } from "./supabase";
import type { Rows } from "./tables";
import { checkDetails } from "./workers";

const PURPOSE = "atrium-worker-details-link";
const DAYS_OPEN = 30;
const MOST_NAMES = 5;
/** Generous, because a whole team may fill this in on one church network. */
const SEARCHES = { most: 300, minutes: 5 };
const SUBMISSIONS = { most: 200, minutes: 60 };
const NEW_WORKERS = { most: 100, minutes: 24 * 60 };

const oldLink = () => new AppError("not_found", "This link no longer works. Ask a leader for a new one.");
const tooMany = () => new AppError("rate_limited", "Too many people are using this link right now. Try again in a few minutes.");

/** False until the SQL for this feature was run. Without that column nothing would stop someone replacing a worker's details. */
const isReady = (rows: Rows, campusId: Id) => rows.workers.every((item) => item.campusId !== campusId || item.detailsFilledAt !== undefined);

export function createWorkerLinkRepository(store: DataStore): WorkerLinkRepository {
  /** The campus comes only from a link we signed, so changing the address never opens another one. */
  function campusFrom(rows: Rows, token: string): Campus | null {
    const [campusId, lastDay, signature, ...rest] = token.split(".");
    if (rest.length > 0 || !isSignedLink(PURPOSE, `${campusId}.${lastDay}`, signature) || !isRealDate(lastDay)) return null;
    const campus = rows.campuses.find((item) => item.id === campusId);
    return campus?.active && todayAt(rows, campusId, store.now()) <= lastDay && isReady(rows, campusId) ? campus : null;
  }

  return {
    async create(actor) {
      assertCan(actor, "workers.manage");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        if (!campusRow(rows, campusId).active || !isReady(rows, campusId)) return null;
        const text = `${campusId}.${addDays(todayAt(rows, campusId, store.now()), DAYS_OPEN)}`;
        return `${text}.${signLink(PURPOSE, text)}`;
      });
    },

    async open(token) {
      if (!isConfigured()) return null;
      return store.read((rows) => {
        const campus = campusFrom(rows, token);
        return campus && { logoText: campus.logoText };
      });
    },

    findNames: async (token, typed, client) =>
      writeCounted(store, null, (tx) => {
        const campus = campusFrom(tx.rows, token);
        if (!campus) return oldLink();
        if (!canSearch(typed)) return [];
        const key = `worker-link-search:${clientKey(client)}`;
        if (triesUsed(tx.rows, key, tx.now) >= SEARCHES.most) return tooMany();
        addTry(tx, key, SEARCHES.minutes);
        return tx.rows.workers
          .filter((item) => item.campusId === campus.id && item.status === "active" && nameMatches(item.fullName, typed))
          .sort((a, b) => a.fullName.localeCompare(b.fullName))
          .slice(0, MOST_NAMES)
          .map((item) => ({ id: item.id, name: item.fullName, isFilled: item.detailsFilledAt !== null }));
      }),

    submit: async (token, { workerId, worker: input }, client) =>
      writeCounted(store, null, (tx): { saved: true } | AppError => {
        const campus = campusFrom(tx.rows, token);
        if (!campus) return oldLink();
        const networkKey = `worker-link:${clientKey(client)}`;
        const newKey = `worker-link-new:${campus.id}`;
        if (triesUsed(tx.rows, networkKey, tx.now) >= SUBMISSIONS.most) return tooMany();

        const { fullName, phone, email, birthDay, birthMonth, birthYear, roleTitle, dateJoined } = input;
        // Named one by one, so nothing else that was sent, such as a sign-in account, is ever saved.
        const details = checkDetails(tx, campus.id, { fullName, phone, email, birthDay, birthMonth, birthYear, roleTitle, dateJoined });
        const team = tx.rows.workers.filter((item) => item.campusId === campus.id);
        const worker = team.find((item) => (workerId ? item.id === workerId && item.status === "active" : isSameName(item.fullName, fullName)));
        if (workerId && !worker) return new AppError("invalid", "Go back and choose your name again.");
        if (worker?.detailsFilledAt) {
          // Sent twice, because the first reply was lost.
          if (worker.phone === details.phone && worker.fullName === fullName) return { saved: true };
          return new AppError("conflict", "These details were filled in already. Ask a leader to change them.");
        }
        if (worker && !workerId) {
          return new AppError(
            "conflict",
            worker.status === "active" ? "This name is on the list. Go back and choose it." : "This name is known already. Ask a leader to add you.",
          );
        }

        const filled = { ...details, detailsFilledAt: tx.now.toISOString() };
        addTry(tx, networkKey, SUBMISSIONS.minutes);
        if (worker) {
          // An email left empty does not remove the one we have.
          tx.update("workers", worker.id, { ...filled, email: email ?? worker.email });
        } else {
          if (triesUsed(tx.rows, newKey, tx.now) >= NEW_WORKERS.most) return new AppError("rate_limited", "Ask a leader to add you to the list.");
          addTry(tx, newKey, NEW_WORKERS.minutes);
          tx.insert("workers", { ...filled, campusId: campus.id, staffId: null, photoFileId: null, status: "active" });
        }
        return { saved: true };
      }),
  };
}
