import { expect, expectAccessible, expectNoOverflow, signIn, test } from "./helpers";

for (const width of [360, 768, 1280]) {
  test(`birthday and announcement pages fit and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, "Ilorin", "Campus admin");
    for (const url of ["/dashboard", "/birthdays", "/birthdays?show=2", "/announcements", "/announcements/new", "/notices/ilorin"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    }
  });
}

test("a notice for parents reaches the public page", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/announcements/new");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Enter a title.")).toBeVisible();
  await page.getByLabel("Who is it for?").selectOption("parents");
  await expect(page.getByText("Do not include a child's name")).toBeVisible();
  await page.getByLabel("Title").fill("Test picnic");
  await page.getByLabel("Message").fill("Bring a hat.");
  // A real 1 pixel PNG, made smaller in the browser before it is sent.
  await page.getByLabel("Picture (optional)").setInputFiles({
    name: "poster.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  });
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/announcements$/);
  await expect(page.getByRole("heading", { name: "Test picnic" })).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/notices/ilorin");
  await expect(page.getByRole("heading", { name: "Test picnic" })).toBeVisible();
  const picture = page.getByRole("img", { name: "Picture for Test picnic" });
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  // The kiosk shows only the code. Parents read notices on their phone, tested in kiosk.spec.ts.
  await signIn(page, "Ilorin", "Kiosk");
  await expect(page.getByRole("heading", { name: "Test picnic" })).toHaveCount(0);
  await page.goto("/notices/lagos-maryland");
  await expect(page.getByRole("heading", { name: "Test picnic" })).toHaveCount(0);
});

test("birthday wishes open WhatsApp with words that can be changed first", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/birthdays?show=today");
  await expect(page.locator("main li").filter({ hasText: "turning 9" })).toBeVisible();
  await page.getByRole("button", { name: /^Send wishes for/ }).first().click();
  await page.getByRole("dialog").getByLabel("Message").fill("Happy birthday!");
  await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=Happy%20birthday!$/);
});

test("a worker marks an announcement as read on the dashboard", async ({ page }) => {
  await signIn(page, "Ilorin", "Worker");
  const card = page.getByRole("article").first();
  await expect(card.getByText("New", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: /^Mark .* as read$/ }).click();
  await expect(card.getByText("Read", { exact: true })).toBeVisible();
  await page.reload();
  await expect(card.getByText("Read", { exact: true })).toBeVisible();
});
