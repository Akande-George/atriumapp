import { expect, expectAccessible, expectNoOverflow, signIn, test } from "./helpers";

for (const width of [360, 768, 1280]) {
  test(`series and lesson pages fit and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, "Ilorin", "Campus admin");
    const check = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    };
    for (const url of ["/lessons", "/lessons?view=calendar", "/series/new", "/series"]) {
      await page.goto(url);
      await check();
    }
    await page.locator("main li a").last().click();
    await page.waitForURL(/\/series\/[0-9a-f-]{36}$/);
    await check();
    await page.locator("main ol a").first().click();
    await page.waitForURL(/\/lessons\/[0-9a-f-]{36}$/);
    await check();
  });
}

test("a series is planned, given a file, and one lesson moved with the later ones", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/series/new");
  await page.getByLabel("Title").fill("Test journey");
  await page.getByLabel("Start date").fill("2030-03-03");
  await page.getByLabel("End date").fill("2030-03-31");
  await page.getByRole("button", { name: "Save series" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Test journey" })).toBeVisible();

  for (const topic of ["First step", "Second step"]) {
    await page.getByRole("link", { name: "Add lesson" }).click();
    await page.getByLabel("Topic").fill(topic);
    await page.getByRole("button", { name: "Save lesson" }).click();
    await expect(page.getByRole("heading", { level: 1, name: topic })).toBeVisible();
    await page.getByRole("link", { name: "Test journey" }).click();
  }
  await page.getByRole("link", { name: /First step/ }).click();
  await page.getByLabel("Add a file").setInputFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 made-up") });
  await expect(page.getByRole("link", { name: /plan\.pdf/ })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /plan\.pdf/ }).click();
  expect((await download).suggestedFilename()).toBe("plan.pdf");

  await page.getByRole("button", { name: "Move to another day" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("New date").fill("2030-03-10");
  await dialog.getByLabel("Move them by the same number of days").check();
  await dialog.getByRole("button", { name: "Move lesson" }).click();
  await expect(page.getByText("2 lessons moved")).toBeVisible();
  await page.getByRole("link", { name: "Test journey" }).click();
  await expect(page.locator("main ol a")).toHaveText([/10 Mar.*First step.*Moved/, /17 Mar.*Second step.*Planned/]);
});

test("a teacher sees this Sunday's lesson but cannot change it", async ({ page }) => {
  await signIn(page, "Ilorin", /^Teacher/);
  await expect(page.getByRole("heading", { name: "This Sunday" })).toBeVisible();
  await page.getByRole("region", { name: "This Sunday" }).getByRole("link").first().click();
  await page.waitForURL(/\/lessons\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Files" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark as taught" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Edit lesson" })).toHaveCount(0);
});

test("a shared series can be planned by a campus but not edited", async ({ page }) => {
  await signIn(page, "Lagos (Maryland)", "Campus admin");
  await page.goto("/series");
  await page.getByRole("link", { name: /All campuses/ }).first().click();
  await expect(page.getByText("Shared with all campuses")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add lesson" })).toHaveCount(0);
  await page.locator("main ol a").first().click();
  await page.getByLabel("Teacher").selectOption({ index: 1 });
  await expect(page.getByText("Teacher saved")).toBeVisible();
});
