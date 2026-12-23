import "server-only";
import type { DataLayer } from "./contracts";
import { createData } from "./server";

export const data: DataLayer = createData();
