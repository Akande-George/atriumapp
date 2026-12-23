import { expect, expectAccessible, expectNoOverflow, signIn, test } from "./helpers";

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
    await signIn(page, "All campuses", "Church admin");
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

const MENUS: Record<string, string[]> = {
  Coordinator: ["Home", "Services", "Sign-in", "Children", "Workers", "Lessons", "Birthdays", "Announcements", "Reports"],
  Teacher: ["Home", "Services", "Children", "My attendance", "Lessons", "Birthdays"],
  Desk: ["Home", "Sign-in", "Children", "Birthdays"],
};

test("each role lands in the right place and sees only its own menu", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveText(["Home", "Services", "Sign-in", "Children", "Workers", "Lessons", "Birthdays", "Announcements", "Reports", "Staff", "Blocks", "Settings"]);
  await expect(page.getByText("Demo data").filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel("Campus", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  for (const role of Object.keys(MENUS)) {
    await page.context().clearCookies();
    await signIn(page, "Ilorin", new RegExp(`^${role}`));
    await expect(menu.getByRole("link")).toHaveText(MENUS[role]);
  }

  await page.context().clearCookies();
  await signIn(page, "Ilorin", "Kiosk");
  await expect(page).toHaveURL(/\/kiosk$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/kiosk$/);
});

test.describe("pages a role may not open", () => {
  test.use({ expectedErrors: [/403/] });

  test("typing the address shows the no-access page", async ({ page }) => {
    await signIn(page, "Ilorin", /^Teacher/);
    for (const path of ["/staff", "/setup", "/settings", "/campuses", "/classes"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
    }
    await page.context().clearCookies();
    await signIn(page, "Ilorin", "Campus admin");
    for (const path of ["/campuses", "/classes"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
    }
  });
});

test("a church admin sets up a new campus with two blocks", async ({ page }) => {
  await signIn(page, "All campuses", "Church admin");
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
});

test("a campus admin invites a teacher, and the change is still there after a reload", async ({ page }) => {
  await signIn(page, "Lagos (Maryland)", "Campus admin");
  await page.goto("/staff");
  await page.getByRole("button", { name: "Invite staff" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Role")).not.toContainText("admin");
  await dialog.getByRole("button", { name: "Invite" }).click();
  await expect(dialog.getByText("Enter a name.")).toBeVisible();

  await dialog.getByLabel("Full name").fill("Testina Sample");
  await dialog.getByLabel("Email").fill("testina@example.com");
  await dialog.getByLabel("Role").selectOption("teacher");
  await dialog.getByLabel("Masterpiece 1").check();
  await dialog.getByRole("button", { name: "Invite" }).click();
  await expect(dialog).toHaveCount(0);

  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: "Testina Sample" });
  await expect(row).toContainText("Invited");
  await row.getByRole("button", { name: /Accept invitation/ }).click();
  await expect(row).toContainText("Active");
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
