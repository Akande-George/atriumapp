import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FileStorage } from "@/data/contracts";
import { notFoundError } from "@/lib/errors";
import type { Id } from "@/types";

/** Keeps uploads in a git-ignored folder beside the mock data. */
export function createLocalStorage(folder: string): FileStorage {
  const fileFor = (id: Id): string => {
    // Only our own ids are used as file names, so nobody can reach another folder.
    if (!/^[0-9a-f-]{36}$/.test(id)) throw notFoundError();
    return path.join(/* turbopackIgnore: true */ folder, id);
  };
  return {
    async put(id, bytes) {
      await mkdir(folder, { recursive: true });
      await writeFile(fileFor(id), bytes, { mode: 0o600 });
    },
    async get(id) {
      return readFile(fileFor(id)).catch(() => {
        throw notFoundError();
      });
    },
    async remove(id) {
      await rm(fileFor(id), { force: true });
    },
  };
}

/** For unit tests. */
export function createMemoryStorage(): FileStorage & { size: () => number } {
  const files = new Map<Id, Uint8Array>();
  return {
    put: async (id, bytes) => void files.set(id, bytes),
    async get(id) {
      const bytes = files.get(id);
      if (!bytes) throw notFoundError();
      return bytes;
    },
    remove: async (id) => void files.delete(id),
    size: () => files.size,
  };
}
