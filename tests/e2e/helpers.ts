import { copyFile, rename } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

/** Every test starts from fresh data on its own server, and fails if the page logs an error it did not expect. */
export const test = base.extend<{ expectedErrors: RegExp[]; watchErrors: void }>({
  expectedErrors: [[], { option: true }],
  baseURL: async ({}, run, info) => {
    const folder = `.data-e2e/${info.parallelIndex}`;
    await copyFile(`${folder}/start.json`, `${folder}/next.json`);
    await rename(`${folder}/next.json`, `${folder}/db.json`);
    await run(`http://localhost:${3100 + info.parallelIndex}`);
  },
  watchErrors: [
    async ({ page, expectedErrors }, run) => {
      const errors: string[] = [];
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      page.on("pageerror", (error) => errors.push(error.message));
      await run();
      expect(errors.filter((text) => !expectedErrors.some((pattern) => pattern.test(text)))).toEqual([]);
    },
    { auto: true },
  ],
});

export async function signIn(page: Page, campus: string, role: string | RegExp) {
  // Someone already signed in is sent away from the login page.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Campus").selectOption({ label: campus });
  await page.getByRole("button", { name: role }).first().click();
  await page.waitForURL(/\/(dashboard|kiosk)$/);
}

/** Opens a service for today and returns its address. */
export async function openService(page: Page): Promise<string> {
  await page.goto("/services");
  await page.getByRole("button", { name: "Open a service" }).click();
  await page.getByRole("button", { name: "Open service", exact: true }).click();
  await page.waitForURL(/\/services\/[0-9a-f-]{36}$/);
  return page.url();
}

/** Worker 1 of a campus has an account, and starts with no duty. */
export const WORKER = "Ilorin Worker 1";

/** Puts someone in a row of the service's schedule, signed in as an admin. Returns to the service page. */
export async function putOnDuty(page: Page, service: string, row: string, person = WORKER) {
  await page.goto(`/schedule/${service.split("/").at(-1)}/edit`);
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: row, exact: true }) });
  const option = card.getByRole("combobox").locator("option", { hasText: person });
  await card.getByRole("combobox").selectOption((await option.getAttribute("value"))!);
  await expect(card.getByRole("button", { name: `Take ${person} off ${row}` })).toBeVisible();
  await page.goto(service);
}

export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${page.url()}`).toBe(0);
}

export async function expectAccessible(page: Page) {
  // Colours are only right once a fade has finished.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
}

export { expect };
