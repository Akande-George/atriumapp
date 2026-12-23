import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, expectNoOverflow, openService, putOnDuty, signIn, test } from "./helpers";

/** A plain square, so no real photo is needed. */
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const openFirstChild = async (page: Page) => {
  await page.goto("/children");
  await page.getByRole("main").getByRole("link", { name: /Samplewood/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/children\/[0-9a-f-]{36}$/);
};

for (const width of [360, 768, 1280]) {
  test(`children pages fit and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, "Ilorin", "Campus admin");
    await openFirstChild(page);
    const child = page.url();
    const family = await page.getByRole("link", { name: "Open family page" }).getAttribute("href");
    for (const url of [child, `${child}/edit`, family!, "/children", "/children/new", "/children/register", "/children/import", "/children/moves"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    }
  });
}

test("desk staff register a first-timer and are warned about a duplicate", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await putOnDuty(page, await openService(page), "Reception");
  await signIn(page, "Ilorin", /^Worker/);
  await page.goto("/children/register");
  await page.getByRole("button", { name: "Register child" }).click();
  for (const message of ["Enter a first name.", "Enter the parent's name.", "Enter a phone number.", "A parent must agree"]) {
    await expect(page.getByText(message)).toBeVisible();
  }
  const fill = async (firstName: string) => {
    await page.getByLabel("First name").fill(firstName);
    await page.getByLabel("Last name").fill("Mockperson");
    await page.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 5}-01-01`);
    await page.getByLabel("Parent name").fill("Robin Mockperson");
    await page.getByLabel("Parent phone").fill("0800 555 0001");
    await page.getByLabel(/The parent agrees/).check();
  };
  await fill("Zuri");
  await page.getByRole("button", { name: "Register child" }).click();
  await expect(page.getByRole("heading", { name: "Zuri Mockperson" })).toBeVisible();
  await expect(page.getByText(/Still needed: Gender/)).toBeVisible();
  expect(page.url()).not.toMatch(/zuri|mockperson|0800/i);

  await page.goto("/children/register");
  await fill("Kito");
  await page.getByLabel("Parent phone").fill("+234 800 555 0001");
  await page.getByRole("button", { name: "Register child" }).click();
  await expect(page.getByText("Robin Mockperson already uses this phone number.")).toBeVisible();
  await page.getByRole("button", { name: "Add to this family" }).click();
  await page.getByLabel("Who gave consent?").fill("Robin Mockperson");
  await page.getByRole("button", { name: "Register child" }).click();
  await expect(page.getByRole("heading", { name: "Kito Mockperson" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Zuri Mockperson/ })).toBeVisible();
});

test("searching finds children by name, parent and phone", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/children");
  const count = page.getByRole("status").filter({ hasText: /child/ });
  await page.getByLabel("Search children").fill("0800 000 0001");
  await expect(count).toHaveText("2 children");
  await page.getByLabel("Search children").fill("alex samplewood");
  await expect(count).toHaveText("2 children");
  await page.getByLabel("Search children").fill("nobody at all");
  await expect(page.getByText("No children match.")).toBeVisible();
  await page.getByLabel("Search children").fill("");
  await page.getByLabel("Only incomplete profiles").check();
  await expect(count).toHaveText("1 child");
  expect(page.url()).toMatch(/\/children$/);
});

test("an admin edits a child, changes class and reads care notes", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openFirstChild(page);
  await page.getByRole("link", { name: "Edit details" }).click();
  await page.getByLabel("Allergies").fill("Eggs (demo note)");
  await page.getByLabel("Preferred name").fill("Sunny");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Sunny/ })).toBeVisible();
  await expect(page.getByText("Eggs (demo note)")).toHaveCount(0);
  await page.getByRole("button", { name: "Show care notes" }).click();
  await expect(page.getByText("Eggs (demo note)")).toBeVisible();

  await page.getByRole("button", { name: "Change class" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("New class").selectOption({ label: "Kings and Priests 2" });
  await dialog.getByLabel("Reason").fill("Helping the older group");
  await dialog.getByRole("button", { name: "Change class" }).click();
  await expect(page.getByText("Helping the older group", { exact: true })).toBeVisible();
  await expect(page.getByText("Kings and Priests 2").first()).toBeVisible();
});

test("children move up only when someone confirms", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/children");
  await page.getByRole("link", { name: /ready to move up or graduate/ }).click();
  await expect(page.getByRole("button", { name: "Move up" })).toBeDisabled();
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: "Move up 2" }).click();
  await expect(page.getByText("Everyone is in the right class for their age.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Graduate 1" }).click();
  await expect(page.getByText("Nobody is ready to graduate.")).toBeVisible();
});

test("a CSV file is checked first, then only good rows are imported and exported", async ({ page }) => {
  await signIn(page, "Lagos (Maryland)", "Campus admin");
  await page.goto("/children/import");
  const year = new Date().getFullYear() - 4;
  const csv = [
    "First name,Last name,Date of birth,Parent name,Parent phone,Data consent",
    `Nia,Csvsample,${year}-01-02,Lee Csvsample,0800 555 0101,yes`,
    `Tau,Csvsample,02/01/${year - 2},Lee Csvsample,0800 555 0101,yes`,
    `Bad,Phone,${year}-01-02,Lee Csvsample,12,yes`,
    `No,Consent,${year}-01-02,Lee Csvsample,0800 555 0101,no`,
  ].join("\n");
  await page.getByLabel("Choose a CSV file").setInputFiles({ name: "children.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("2 rows will be left out")).toBeVisible();
  await expect(page.getByText("Enter a valid phone number.")).toBeVisible();
  await page.getByRole("button", { name: "Import 2 children" }).click();
  await expect(page).toHaveURL(/\/children$/);
  await page.getByLabel("Search children").fill("csvsample");
  await expect(page.getByText("2 children", { exact: true })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const text = await readFile(await (await download).path(), "utf8");
  expect(text.trim().split("\r\n")).toHaveLength(3);
  expect(text).toContain("Nia Csvsample");
});

test("a photo is private to people who may see the child", async ({ page, browser, baseURL }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openFirstChild(page);
  await page.getByRole("button", { name: "Record a new answer for using photos" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Who answered?").fill("Demo Parent");
  await dialog.getByRole("button", { name: "Save answer" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel(/^Add photo/).setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: TINY_PNG });
  const photo = page.getByRole("img", { name: /^Photo of/ });
  await expect(photo).toBeVisible();
  const path = (await photo.getAttribute("src"))!;
  expect((await page.request.get(path)).status()).toBe(200);

  const stranger = await browser.newContext({ baseURL });
  const other = await stranger.newPage();
  expect((await other.request.get(path)).status()).toBe(404);
  await signIn(other, "Lagos (Maryland)", "Campus admin");
  expect((await other.request.get(path)).status()).toBe(404);
  await stranger.close();
});

test.describe("records that belong to someone else", () => {
  test.use({ expectedErrors: [/404/, /403/] });

  test("cannot be opened by changing the address", async ({ page }) => {
    await signIn(page, "Lagos (Maryland)", "Campus admin");
    await openFirstChild(page);
    const child = new URL(page.url()).pathname;
    const family = (await page.getByRole("link", { name: "Open family page" }).getAttribute("href"))!;
    await page.context().clearCookies();
    await signIn(page, "Ilorin", "Campus admin");
    for (const path of [child, `${child}/edit`, family]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "We could not find that" })).toBeVisible();
    }
  });

  test("a teacher sees one class and cannot edit", async ({ page }) => {
    await signIn(page, "Ilorin", "Campus admin");
    await putOnDuty(page, await openService(page), "Masterpiece 1");
    await signIn(page, "Ilorin", /^Worker/);
    await page.goto("/children");
    await expect(page.getByLabel("Class").getByRole("option")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Export CSV" })).toHaveCount(0);
    await openFirstTeacherChild(page);
    await expect(page.getByRole("link", { name: "Edit details" })).toHaveCount(0);
    await page.goto(`${page.url()}/edit`);
    await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible();
  });
});

async function openFirstTeacherChild(page: Page) {
  await page.getByRole("main").getByRole("table").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/children\/[0-9a-f-]{36}$/);
}
