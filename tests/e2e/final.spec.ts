import { expect, expectAccessible, expectNoOverflow, openService, signIn, test } from "./helpers";

test("pages and files are sent with security headers", async ({ page }) => {
  const login = await page.goto("/login");
  const headers = login!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("same-origin");
  expect(headers["x-powered-by"]).toBeUndefined();

  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/reports");
  await page.getByRole("link", { name: /^Report for/ }).first().click();
  const pdf = await page.request.get((await page.getByRole("link", { name: "Download PDF" }).first().getAttribute("href"))!);
  expect(pdf.headers()["content-security-policy"]).toBe("default-src 'none'; sandbox");
  expect(pdf.headers()["cache-control"]).toContain("private");

  const { value } = (await page.context().cookies()).find((item) => item.name === "atrium_session")!;
  const cookie = (await page.context().cookies()).find((item) => item.value === value)!;
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
});

test("a changed session cookie signs nobody in", async ({ page }) => {
  await signIn(page, "Ilorin", /^Worker/);
  const [cookie] = await page.context().cookies();
  const [head, , signature] = cookie.value.split(".");
  const payload = Buffer.from(JSON.stringify({ campusId: null, sub: "00000000-0000-4000-8000-000000000000", exp: 4102444800 })).toString("base64url");
  await page.context().addCookies([{ ...cookie, value: `${head}.${payload}.${signature}` }]);
  await page.goto("/children");
  await expect(page).toHaveURL(/\/login$/);
});

test("the register works on a slow phone connection", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await page.goto("about:blank");

  // Slow 3G: 400 kilobits a second, with 400 milliseconds before each reply. Nothing is kept from before.
  const client = await page.context().newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await client.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 });
  let bytes = 0;
  client.on("Network.loadingFinished", ({ encodedDataLength }) => void (bytes += encodedDataLength));
  const start = Date.now();
  await page.goto(service, { waitUntil: "commit" });
  const buttons = page.getByRole("button", { name: /^Mark .* present$/ });
  await expect(buttons.first()).toBeVisible({ timeout: 30_000 });
  const visible = Date.now() - start;
  await page.waitForLoadState("load");
  await page.waitForLoadState("networkidle");
  test.info().annotations.push({ type: "slow 3G", description: `names after ${visible} ms, ${Math.round(bytes / 1024)} KB in all` });
  console.log(`slow 3G: names after ${visible} ms, ${Math.round(bytes / 1024)} KB in all, quiet after ${Date.now() - start} ms`);
  expect(visible).toBeLessThan(10_000);

  // Several quick taps each show at once, and all are saved.
  for (let index = 0; index < 4; index++) await buttons.first().click();
  await expect(page.getByText("Saving").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Undo$/ })).toHaveCount(4);
  await expect(page.getByText("Saving")).toHaveCount(0, { timeout: 20_000 });
  await client.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.goto(service);
  await expect(page.getByRole("group", { name: "Attendance totals" }).locator("> div").first()).toContainText("4");
});

test("a child is marked present and a dialog is used with only the keyboard", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const present = page.getByRole("button", { name: /^Mark .* present$/ }).first();
  await present.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /Undo$/ })).toHaveCount(1);

  const close = page.getByRole("button", { name: "Close service" });
  await close.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let index = 0; index < 6; index++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(close).toBeFocused();
});

test("pages still fit when zoomed to 400%", async ({ page }) => {
  // A 1280px screen at 400% has room for 320px.
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page, "Ilorin", "Campus admin");
  for (const path of ["/dashboard", "/children", "/children/new", "/services", "/workers", "/lessons", "/announcements", "/reports", "/staff", "/birthdays"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoOverflow(page);
  }
});

test("reports, lessons and children are readable in dark mode", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  for (const path of ["/dashboard", "/children", "/services", "/lessons", "/reports", "/announcements"]) {
    await page.goto(path);
    await expect(page.locator("html.dark, .dark").first()).toBeAttached();
    await expectAccessible(page);
  }
});

test("no list shows more than 20 records at a time", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.setViewportSize({ width: 360, height: 740 });
  const service = await openService(page);
  const rows = page.getByRole("main").getByRole("button", { name: /^Mark .* present$/ });
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThanOrEqual(20);
  await expect(page.getByText("Page 1 of 4")).toBeVisible();
  const first = await rows.first().getAttribute("aria-label");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 4")).toBeVisible();
  expect(await rows.first().getAttribute("aria-label")).not.toBe(first);
  await expectNoOverflow(page);
  await expectAccessible(page);

  for (const address of ["/children", "/workers", "/services", "/schedule", "/staff", `${service}/workers`]) {
    await page.goto(address);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const list of await page.getByRole("main").getByRole("list").all()) {
      expect(await list.locator(":scope > li").count(), address).toBeLessThanOrEqual(20);
    }
  }
});
