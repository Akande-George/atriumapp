import { expect, expectAccessible, expectNoOverflow, openService, putOnDuty, signIn, test } from "./helpers";

for (const width of [360, 768, 1280]) {
  test(`worker pages fit and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, "Ilorin", "Campus admin");
    const service = await openService(page);
    await putOnDuty(page, service, "Masterpiece 1");
    const check = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    };
    await page.goto(`${service}/workers`);
    await page.getByRole("button", { name: /^Mark .* present$/ }).first().click();
    await expect(page.getByLabel(/^Arrival time for/)).toHaveValue(/^\d\d:\d\d$/);
    await check();
    await page.goto("/workers/new");
    await check();
    await page.goto("/workers");
    await check();
    await page.getByRole("link", { name: /Ilorin Worker 1|^View Ilorin Worker 1$|^(View )?Masterpiece 1/ }).first().click();
    await page.waitForURL(/\/workers\/[0-9a-f-]{36}$/);
    await check();
  });
}

test("a worker is added, marked late with a time, and shown as served", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/workers/new");
  await page.getByRole("button", { name: "Save worker" }).click();
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await page.getByLabel("Full name").fill("Aatest Sampleworker");
  await page.getByLabel("Phone").fill("0800 000 0998");
  await page.getByLabel("Day").fill("29");
  await page.getByLabel("Month").selectOption("2");
  await page.getByRole("button", { name: "Save worker" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aatest Sampleworker" })).toBeVisible();
  await expect(page.getByText("29 February")).toBeVisible();

  const service = await openService(page);
  await putOnDuty(page, service, "Masterpiece 1", "Aatest Sampleworker");
  await page.getByRole("link", { name: "Worker attendance" }).click();
  await page.getByRole("button", { name: "Other marks for Aatest Sampleworker" }).click();
  await page.getByRole("menuitem", { name: "Mark late" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByLabel("Arrival time for Aatest Sampleworker").fill("09:25");
  await page.getByLabel("Show").focus();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.goto(`${service}/workers`);
  await page.getByLabel("Show").selectOption("served");
  await expect(page.locator("main li")).toHaveCount(1);
  await expect(page.getByLabel("Arrival time for Aatest Sampleworker")).toHaveValue("09:25");
});

test("a worker sees their own attendance, and everyone who serves", async ({ page }) => {
  await signIn(page, "Ilorin", /^Worker/);
  await page.goto("/my-attendance");
  await expect(page.getByText("of 12 days")).toBeVisible();
  await page.goto("/workers");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Workers");
});
