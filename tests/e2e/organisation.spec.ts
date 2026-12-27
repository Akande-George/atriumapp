import { expect, expectAccessible, expectNoOverflow, fillSignIn, openService, putOnDuty, signIn, test } from "./helpers";

const ADMIN_PAGES = ["/dashboard", "/staff", "/setup", "/settings", "/campuses", "/classes", "/choose-campus"];

test("a signed-out visitor is sent to the login page", async ({ page }) => {
  for (const path of ["/", ...ADMIN_PAGES, "/kiosk"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

for (const width of [360, 768, 1280]) {
  test(`every admin page fits and is accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/login");
    await expectNoOverflow(page);
    await expectAccessible(page);
    await signIn(page, "All campuses", "Head admin");
    await page.goto("/choose-campus");
    await page.getByRole("main").getByLabel("Campus").selectOption({ label: "Ilorin" });
    await expect(page.getByRole("heading", { level: 1, name: "Ilorin" })).toBeVisible();
    for (const path of ADMIN_PAGES) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expectNoOverflow(page);
      await expectAccessible(page);
    }
  });
}

const LEADER_MENU = ["Home", "Services", "Sign-in", "Children", "Schedule", "Workers", "Lessons", "Birthdays", "Announcements", "Reports", "Atrium Leaders", "Blocks", "Settings"];
const WORKER_MENU = ["Home", "Services", "Sign-in", "Children", "Schedule", "Workers", "My attendance", "Lessons", "Birthdays", "Reports"];

test("each role lands in the right place and sees only its own menu", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveText(LEADER_MENU);
  await expect(page.getByText(/demo|made up/i)).toHaveCount(0);
  // A long menu scrolls by itself, so signing out is always in reach.
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel("Campus", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(page, "Ilorin", "HOD");
  await expect(menu.getByRole("link")).toHaveText(LEADER_MENU);
  await signIn(page, "Ilorin", "Worker");
  await expect(menu.getByRole("link")).toHaveText(WORKER_MENU);

  await page.context().clearCookies();
  await signIn(page, "Ilorin", "Kiosk");
  await expect(page).toHaveURL(/\/kiosk$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/kiosk$/);
});

test("a worker sees the campus but finds nothing to plan, open, close or add", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await putOnDuty(page, service, "Masterpiece 1");
  await signIn(page, "Ilorin", "Worker");
  const buttons = page.getByRole("main").getByRole("button");
  const links = page.getByRole("main").getByRole("link");
  const visits: [string, RegExp][] = [
    ["/services", /open a service/i],
    [service, /close service|change schedule|schedule people|edit/i],
    [`${service}/workers`, /^mark|other marks|change schedule|correct/i],
    [service.replace("/services/", "/schedule/"), /change schedule/i],
    ["/workers", /add worker/i],
    ["/children", /export|import/i],
    ["/reports", /export/i],
  ];
  for (const [path, forbidden] of visits) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toHaveCount(0);
    await expect(buttons.filter({ hasText: forbidden })).toHaveCount(0);
    await expect(links.filter({ hasText: forbidden })).toHaveCount(0);
  }
  await page.goto("/workers");
  await page.getByRole("table").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/workers\/[0-9a-f-]{36}$/);
  await expect(links.filter({ hasText: "Edit details" })).toHaveCount(0);
  await expect(page.locator("input[type=file]")).toHaveCount(0);
});

test.describe("pages a role may not open", () => {
  test.use({ expectedErrors: [/403/] });

  test("typing the address shows the no-access page", async ({ page }) => {
    await signIn(page, "Ilorin", "Worker");
    for (const path of ["/staff", "/setup", "/settings", "/campuses", "/classes", "/announcements", "/workers/new", "/series/new"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
    }
    await page.context().clearCookies();
    await signIn(page, "Ilorin", "Campus admin");
    for (const path of ["/campuses", "/classes"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
      // A page without a title still keeps its distance from the edge of the panel.
      const message = (await page.locator("#main > *").first().boundingBox())!;
      const panel = (await page.locator("#main").boundingBox())!;
      expect(message.y - panel.y).toBeGreaterThanOrEqual(24);
    }
  });
});

test("a head admin sets up a new campus with two blocks", async ({ page }) => {
  await signIn(page, "All campuses", "Head admin");
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/choose-campus$/);
  await page.getByRole("complementary").getByLabel("Campus").selectOption({ label: "Uyo" });
  await expect(page.getByRole("heading", { level: 1, name: "Uyo" })).toBeVisible();
  await page.goto("/setup");
  await expect(page.getByRole("button", { name: "Finish setup" })).toBeDisabled();

  await page.getByRole("button", { name: "Two blocks" }).click();
  await expect(page.getByLabel("Block name", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Every class has a block.")).toBeVisible();

  await page.getByLabel("New block name").fill("Garden");
  await page.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByLabel("Block name", { exact: true })).toHaveCount(3);
  await page.getByLabel("Block for Masterpiece 1").selectOption({ label: "Garden" });
  await expect(page.getByText("Class moved")).toBeVisible();
  await page.getByRole("button", { name: "Remove Garden" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /class/i })).toBeVisible();

  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page.getByRole("button", { name: "Finish setup" })).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Announcements", exact: true })).toBeVisible();
  await expect(page.getByText("This campus is not set up yet")).toHaveCount(0);

  // With nothing recorded yet, each card says so and offers the next step.
  await expect(page.getByRole("region", { name: "Today" }).getByRole("link", { name: "Go to services" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Birthdays" })).toContainText("No birthdays in the next 7 days.");
  await expect(page.getByRole("region", { name: "Children present" })).toContainText("Numbers appear here after the first service closes.");
  await expectAccessible(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoOverflow(page);
  await page.getByRole("link", { name: "Go to services" }).click();
  await page.waitForURL(/\/services$/);
});

test("someone can check the password they typed, and it starts hidden", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/login");
  const box = page.getByLabel("Password", { exact: true });
  const eye = page.getByRole("button", { name: "Show password" });
  await box.fill("sample password");
  await expect(box).toHaveAttribute("type", "password");
  await eye.click();
  await expect(box).toHaveAttribute("type", "text");
  await expect(box).toHaveValue("sample password");
  await expect(eye).toHaveAttribute("aria-pressed", "true");
  await expectNoOverflow(page);
  await expectAccessible(page);
  await eye.press("Enter");
  await expect(box).toHaveAttribute("type", "password");
  await expect(page).toHaveURL(/\/login$/);
});

test("a head admin opens a campus from its card", async ({ page }) => {
  // The card shows the last 7 days. On a Sunday the starting data has no service in them, so this makes one.
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.getByRole("button", { name: "Close service" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close service" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 740 });
  await signIn(page, "All campuses", "Head admin");
  const campuses = page.getByRole("region", { name: "Campuses" });
  await expect(campuses.getByRole("button")).toHaveCount(8);
  await expect(campuses.getByRole("button", { name: /^Uyo/ })).toContainText("Not set up yet");
  await expect(campuses.getByRole("button", { name: /^Ilorin/ })).toContainText("attendance");
  await expectNoOverflow(page);
  await expectAccessible(page);
  await campuses.getByRole("button", { name: /^Ilorin/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ilorin" })).toBeVisible();
});

test("a campus admin invites a worker, and the change is still there after a reload", async ({ page, request }, info) => {
  await signIn(page, "Lagos (Maryland)", "Campus admin");
  await page.goto("/staff");
  await page.getByRole("button", { name: "Invite Atrium Leader" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Role")).not.toContainText("admin");
  await dialog.getByRole("button", { name: "Invite" }).click();
  await expect(dialog.getByText("Enter a name.")).toBeVisible();

  await dialog.getByLabel("Full name").fill("Testina Sample");
  await dialog.getByLabel("Email").fill("testina@example.com");
  await dialog.getByLabel("Role").selectOption("worker");
  await dialog.getByRole("button", { name: "Invite" }).click();
  await expect(page.getByText("Emailed to testina@example.com.")).toBeVisible();
  await expectAccessible(page);

  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: "Testina Sample" });
  await expect(row).toContainText("Invited");
  await row.getByRole("button", { name: "Password link for Testina Sample" }).click();
  const link = await page.getByRole("dialog").getByText(/\/welcome#/).innerText();
  const emails = await (await request.get(`http://localhost:${3200 + info.parallelIndex}/emails`)).json();
  expect(emails).toHaveLength(2);
  expect(emails[1]).toMatchObject({ to: ["testina@example.com"], from: "Atrium <atrium@example.com>", text: expect.stringContaining(link) });
  await expectAccessible(page);

  // Testina opens it on their own phone.
  await page.context().clearCookies();
  await page.goto(link);
  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("New password").fill("four unrelated words");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL(/\/dashboard$/);

  // The link works once. The password works again.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.goto(link);
  await page.getByLabel("New password").fill("another four words");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByText("This link no longer works. Ask for a new one.")).toBeVisible();
  await page.goto("/login");
  await fillSignIn(page, "testina@example.com", "not the password");
  await expect(page.getByText("That email or password is not right.")).toBeVisible();
  await expectAccessible(page);
  await fillSignIn(page, "testina@example.com", "four unrelated words");
  await page.waitForURL(/\/dashboard$/);
});

test("dark mode is readable for staff, and the kiosk stays light", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await signIn(page, "Ilorin", "Campus admin");
  // The app starts light even when the device is dark. Dark is a choice.
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Switch between light and dark" }).first().click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  for (const path of ["/dashboard", "/staff", "/setup"]) {
    await page.goto(path);
    await expectAccessible(page);
  }
  await page.context().clearCookies();
  await signIn(page, "Ilorin", "Kiosk");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expectAccessible(page);
});

test("someone who forgot their password gets a link by email, and a stranger learns nothing", async ({ page, request }, info) => {
  const emails = async () => (await request.get(`http://localhost:${3200 + info.parallelIndex}/emails`)).json();
  const answer = page.getByText("If that address has an account, a link is on its way.");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // Both pages have an "Email" box.
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(answer).toBeVisible();
  await expectNoOverflow(page);
  await expectAccessible(page);

  await page.getByLabel("Email").fill("admin.church@example.com");
  await page.getByRole("button", { name: "Send again" }).click();
  await expect.poll(async () => (await emails()).length).toBe(1);
  const [email] = await emails();
  expect(email.to).toEqual(["admin.church@example.com"]);
  await page.goto(email.text.match(/http\S+/)[0]);
  await page.getByLabel("New password").fill("four unrelated words");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL(/\/dashboard$/);
});
