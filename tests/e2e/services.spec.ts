import type { Page } from "@playwright/test";
import { expect, expectAccessible, expectNoOverflow, openService, putOnDuty, signIn, test } from "./helpers";

const presentCount = (page: Page, count: number) =>
  expect(page.getByRole("group", { name: "Attendance totals" }).locator("> div").first()).toContainText(`Present${count}`);

for (const width of [360, 768, 1280]) {
  test(`service pages fit and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, "Ilorin", "Campus admin");
    const service = await openService(page);
    await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    for (const url of [service, `${service}/pickup`, `${service}/print`, "/services", "/children/follow-up"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    }
  });
}

test("the printable register shows each parent's phone number", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto(`${await openService(page)}/print`);
  await expect(page.getByRole("columnheader", { name: "Parent's phone" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: /^0800 000 \d{4}$/ }).first()).toBeVisible();
});

test("names are shown in full on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const cut = await page.locator("main li p.font-medium > span:first-child").evaluateAll((names) =>
    names.filter((name) => name.scrollWidth > name.clientWidth + 1 && getComputedStyle(name).overflow !== "visible").map((name) => name.textContent),
  );
  expect(cut).toEqual([]);
  const overlaps = await page.locator("main li").first().evaluate((item) => {
    const text = item.querySelector("p.font-medium")!.parentElement!.getBoundingClientRect();
    const buttons = item.querySelector("[role=status]")!.parentElement!.getBoundingClientRect();
    return text.right > buttons.left;
  });
  expect(overlaps).toBe(false);
});

test("a worker marks children, undoes one, and records a pickup", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await putOnDuty(page, service, "Masterpiece 1");
  await signIn(page, "Ilorin", "Worker");
  await page.goto(service);
  await expect(page.getByRole("button", { name: "Close service" })).toHaveCount(0);

  const present = page.getByRole("button", { name: /^Mark .* present$/ });
  await present.first().click();
  await presentCount(page, 1);
  await present.first().click();
  await presentCount(page, 2);
  await expect(page.getByText("Saved", { exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: /Undo$/ }).first().click();
  await presentCount(page, 1);
  await page.getByRole("button", { name: /^Other marks for/ }).first().click();
  await page.getByRole("menuitem", { name: "Mark excused" }).click();
  await expect(page.getByText("Saving", { exact: true })).toHaveCount(0);
  await page.reload();
  await presentCount(page, 1);

  await page.getByRole("link", { name: "Pickup" }).click();
  await page.getByRole("button", { name: /^Record pickup for/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Confirm pickup" })).toBeDisabled();
  await dialog.getByRole("radio").nth(1).check();
  await dialog.getByRole("button", { name: "Confirm pickup" }).click();
  await expect(page.getByRole("heading", { name: "Everyone has been collected" })).toBeVisible();
});

test("a service closes only when everyone has been collected, then needs a reason to change", async ({ page }) => {
  await signIn(page, "Lagos (Maryland)", "Campus admin");
  const service = await openService(page);
  await expect(page.getByRole("heading", { name: "By class", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const close = async () => {
    await page.getByRole("button", { name: "Close service" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Close service" }).click();
  };
  await close();
  await expect(page.getByText("1 child is still signed in. Record each pickup before closing.")).toBeVisible();

  await page.goto(`${service}/pickup`);
  await page.getByRole("button", { name: /^Record pickup for/ }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Confirm pickup" }).click();
  await expect(page.getByRole("heading", { name: "Everyone has been collected" })).toBeVisible();
  await page.goto(service);
  await close();
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /present$/ })).toHaveCount(0);

  await page.getByLabel("Show").selectOption("absent");
  await page.getByRole("button", { name: /^Correct / }).first().click();
  await page.getByRole("dialog").getByLabel("Change to").selectOption("excused");
  await page.getByRole("dialog").getByLabel("Reason").fill("Parent told us earlier");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByRole("group", { name: "Attendance totals" }).locator("> div").nth(2)).toContainText("Excused1");
});

test.describe("a lost connection", () => {
  test.use({ expectedErrors: [/Failed to load resource/] });

  test("a tap made without a connection stays visible and is sent later", async ({ page, context }) => {
    await signIn(page, "Ilorin", "Campus admin");
    const service = await openService(page);
    await page.route("**/services/**", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
    await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
    await expect(page.getByText("1 mark is not saved")).toBeVisible();
    await presentCount(page, 1);
    await page.unroute("**/services/**");
    await context.setOffline(true);
    // Switched back too soon, the browser never says that the connection returned.
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await context.setOffline(false);
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.goto(service);
    await presentCount(page, 1);
  });

  test("a tap is sent again by itself when the first try after reconnecting fails too", async ({ page }) => {
    await signIn(page, "Ilorin", "Campus admin");
    await openService(page);
    let tries = 0;
    await page.route("**/services/**", (route) => {
      if (route.request().method() !== "POST") return route.continue();
      tries += 1;
      return tries <= 2 ? route.abort() : route.continue();
    });
    await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
    await expect(page.getByText("1 mark is not saved")).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    expect(tries).toBe(3);
  });
});

test.describe("another campus", () => {
  test.use({ expectedErrors: [/404/] });
  test("another campus's service cannot be opened by changing the address", async ({ page }) => {
    await signIn(page, "Lagos (Maryland)", "Campus admin");
    const service = await openService(page);
    await page.context().clearCookies();
    await signIn(page, "Ilorin", "Campus admin");
    for (const path of [service, `${service}/pickup`, `${service}/print`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "We could not find that" })).toBeVisible();
    }
  });
});

test("a leader deletes a service and its data, after typing its name", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page, "Mistaken service");
  await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete service" }).click();
  const dialog = page.getByRole("dialog");
  const remove = async (name: string) => {
    await dialog.getByLabel('Type "Mistaken service" to confirm').fill(name);
    await dialog.getByRole("button", { name: "Delete permanently" }).click();
  };
  await remove("Something else");
  await expect(dialog.getByText("The name does not match.")).toBeVisible();
  await remove("Mistaken service");
  await expect(dialog.getByText(/^Children are still signed in/)).toBeVisible();
  await expectAccessible(page);

  await page.goto(service);
  await page.getByRole("button", { name: /Undo$/ }).first().click();
  await expect(page.getByText("Saving", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete service" }).click();
  await remove("Mistaken service");
  await page.waitForURL(/\/services$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Mistaken service")).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, "Ilorin", "Worker");
  await page.goto("/services");
  await page.getByRole("main").getByRole("link", { name: /^View / }).first().click();
  await page.waitForURL(/\/services\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete service" })).toHaveCount(0);
});
