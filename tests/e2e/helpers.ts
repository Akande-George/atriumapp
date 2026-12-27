import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

/** Every test starts from fresh data on its own server, and fails if the page logs an error it did not expect. */
export const test = base.extend<{ expectedErrors: RegExp[]; watchErrors: void }>({
  expectedErrors: [[], { option: true }],
  baseURL: async ({}, run, info) => {
    const reset = await fetch(`http://localhost:${3200 + info.parallelIndex}/reset`, { method: "POST" });
    expect(reset.ok).toBe(true);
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

export type RoleName = "Head admin" | "Campus admin" | "HOD" | "Worker" | "Kiosk";
const ACCOUNTS: Record<RoleName, string> = { "Head admin": "admin", "Campus admin": "campus-admin", HOD: "hod", Worker: "worker-1", Kiosk: "kiosk" };

export async function fillSignIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Signs in as a role in a campus, or as the head admin of "All campuses". */
export async function signIn(page: Page, campus: string, role: RoleName) {
  // Someone already signed in is sent away from the login page.
  await page.context().clearCookies();
  await page.goto("/login");
  const place = role === "Head admin" ? "church" : campus.split(" ")[0].toLowerCase();
  await fillSignIn(page, `${ACCOUNTS[role]}.${place}@example.com`, "sample password");
  await page.waitForURL(/\/(dashboard|kiosk)$/);
}

/** Opens a service for today and returns its address. */
export async function openService(page: Page, name?: string): Promise<string> {
  await page.goto("/services");
  await page.getByRole("button", { name: "Open a service" }).click();
  if (name) await page.getByLabel(/^(Service )?[Nn]ame/).fill(name);
  await page.getByRole("button", { name: "Open service", exact: true }).click();
  await page.waitForURL(/\/services\/[0-9a-f-]{36}$/);
  return page.url();
}

/** Worker 1 of a campus has an account. */
export const WORKER = "Ilorin Worker 1";

/** Puts someone in a row of the service's schedule, signed in as an admin. Returns to the service page. */
export async function putOnDuty(page: Page, service: string, row: string, person = WORKER) {
  await page.goto(`/schedule/${service.split("/").at(-1)}/edit`);
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: row, exact: true }) });
  await card.getByRole("button", { name: `Add people to ${row}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search workers").fill(person);
  await dialog.getByRole("checkbox", { name: new RegExp(`^${person}(?!\\d)`) }).check();
  await dialog.getByRole("button", { name: "Add 1 person" }).click();
  await expect(card.getByRole("button", { name: `Take ${person} off ${row}` })).toBeVisible();
  await page.goto(service);
}

export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${page.url()}`).toBe(0);
}

export async function expectAccessible(page: Page) {
  // Colours are only right once a fade has finished. The page itself fades in after the loading shapes have gone.
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-slot="skeleton"]') &&
      document.getAnimations().every((animation) => animation.playState !== "running" || animation.effect?.getComputedTiming().endTime === Infinity),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
}

export { expect };
