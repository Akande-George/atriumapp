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
    await page.goto("/workers/import");
    await check();
    await page.goto("/workers");
    await check();
    await page.getByRole("link", { name: /Ilorin Worker 1|^View Ilorin Worker 1$|^(View )?Masterpiece 1/ }).first().click();
    await page.waitForURL(/\/workers\/[0-9a-f-]{36}$/);
    await check();
  });
}

test("workers are imported from a CSV file after a check, and a second time nobody is added twice", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/workers");
  await page.getByRole("link", { name: "Import" }).click();
  const csv = [
    "Full name,Role,Phone,Email,Birthday,Date joined",
    "Ada Csvworker,Teacher,0800 555 0201,ada@example.com,29-Feb,31/01/2026",
    "Ben Csvworker,Helper,8005550202,,,",
    "Bad Phone,Helper,12,,,",
    "Bad Birthday,Helper,0800 555 0203,,soon,",
    "ada  csvworker,Teacher,+2348005550201,,,",
  ].join("\n");
  const choose = () => page.getByLabel("Choose a CSV file").setInputFiles({ name: "workers.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await choose();
  await expect(page.getByText("3 rows will be left out")).toBeVisible();
  await expect(page.getByText("This worker is in the file twice.")).toBeVisible();
  await expect(page.getByText("Write the birthday as 31/03 or 31/03/1990.")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Import 2 workers" }).click();
  await expect(page).toHaveURL(/\/workers$/);
  await page.getByLabel("Search workers").fill("csvworker");
  await page.getByRole("link", { name: "View Ada Csvworker" }).click();
  await expect(page.getByText("29 February")).toBeVisible();

  await page.goto("/workers/import");
  await choose();
  await expect(page.getByText("This worker is already in this campus.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Import 0 workers" })).toBeDisabled();

  await signIn(page, "Ilorin", "Worker");
  await page.goto("/workers/import");
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
});

test("a duplicate worker is deleted from the list, with a loader while it is saved", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/workers/import");
  const csv = "Full name,Role,Phone\nTwice Added,Helper,0800 555 0301\nTwice Added,Teacher,0800 555 0302";
  await page.getByLabel("Choose a CSV file").setInputFiles({ name: "workers.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Import 2 workers" }).click();
  await expect(page).toHaveURL(/\/workers$/);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByLabel("Search workers").fill("0800 555 0302");
  const button = page.getByRole("button", { name: "Delete Twice Added" });
  await expectNoOverflow(page);
  await expectAccessible(page);
  await button.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Teacher");
  await expectNoOverflow(page);
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(button).toBeFocused();

  await button.click();
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/workers", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await dialog.getByRole("button", { name: "Delete worker" }).click();
  const waiting = dialog.getByRole("button", { name: "Deleting" });
  await expect(waiting).toBeDisabled();
  await expect(waiting).toHaveAttribute("aria-busy", "true");
  await expect(waiting.locator('[data-slot="spinner"]')).toBeVisible();
  answer();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Search workers").fill("twice added");
  await expect(page.getByText("1 worker", { exact: true })).toBeVisible();
  await expect(button).toHaveCount(1);

  await signIn(page, "Ilorin", "Worker");
  await page.goto("/workers");
  await expect(page.getByRole("heading", { level: 1, name: "Workers" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Delete / })).toHaveCount(0);
});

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
  // Everyone in the campus is listed, and the one person on the schedule comes first.
  await expect(page.locator("main li").first()).toContainText("Aatest Sampleworker");
  await expect(page.locator("main li").nth(1)).toContainText("Not on the schedule");
  await page.getByLabel("Show").selectOption("scheduled");
  await expect(page.locator("main li")).toHaveCount(1);
  await page.getByLabel("Show").selectOption("");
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
  await signIn(page, "Ilorin", "Worker");
  await page.goto("/my-attendance");
  await expect(page.getByText("of 12 days")).toBeVisible();
  await page.goto("/workers");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Workers");
});
