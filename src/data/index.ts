import "server-only";
import type { DataLayer } from "./contracts";
import { createMockData } from "./mock";

/** The one place that chooses which version of the data layer the app uses. */
export const data: DataLayer = createMockData();
