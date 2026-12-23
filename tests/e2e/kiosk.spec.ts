import type { Page } from "@playwright/test";
import { expect, expectAccessible, expectNoOverflow, openService, signIn, test } from "./helpers";

const KIOSK_SIZES = [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];
const change = async (page: Page, role: string | RegExp) => {
  await page.context().clearCookies();
  await signIn(page, "Ilorin", role);
};
async function enterFamily(page: Page, pin = "1200") {
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Your phone number").fill("0800 000 0001");
  await page.getByLabel("Your family PIN").fill(pin);
  await page.getByRole("button", { name: "Continue" }).click();
}
async function chooseEveryone(page: Page) {
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
}
const readCode = async (page: Page) => (await page.getByRole("status").locator("[aria-hidden]").textContent())!;

for (const size of KIOSK_SIZES) {
  test(`kiosk screens fit and are accessible at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await signIn(page, "Ilorin", "Campus admin");
    await openService(page);
    await page.goto("/sign-in");
    await expectNoOverflow(page);
    await expectAccessible(page);
    await change(page, "Kiosk");
    const check = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    };
    await check();
    await page.getByRole("button", { name: "Collect children" }).click();
    await check();
    await page.getByRole("button", { name: "Cancel" }).click();
    await enterFamily(page);
    await page.getByRole("checkbox").first().check();
    await check();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Your pickup code")).toBeVisible();
    await expectNoOverflow(page);
    await expectAccessible(page);
  });
}

test("a family signs in, asks for pickup, and a teacher releases each child", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);

  await change(page, "Kiosk");
  await enterFamily(page, "9999");
  await expect(page.getByText("That phone number and PIN do not match.")).toBeVisible();
  await page.getByLabel("Your family PIN").fill("1200");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Samplewood")).toHaveCount(0);
  await chooseEveryone(page);
  await page.getByRole("button", { name: "Sign in" }).click();
  const code = await readCode(page);
  expect(code).toMatch(/^\d{4}$/);
  expect(page.url()).toMatch(/\/kiosk$/);
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Collect children" }).click();
  await page.getByLabel("Your pickup code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();

  await change(page, "Campus admin");
  await page.goto(service);
  await expect(page.getByText("2 children are waiting to be collected")).toBeVisible();
  await page.goto(`${service}/pickup`);
  await expect(page.getByText(/Family is here/)).toHaveCount(2);
  for (const left of [1, 0]) {
    await page.getByRole("button", { name: /^Record pickup for/ }).first().click();
    await page.getByRole("dialog").getByRole("radio").first().check();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm pickup" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(/Family is here/)).toHaveCount(left);
  }
  await expect(page.getByRole("heading", { name: "Everyone has been collected" })).toBeVisible();
});

test("someone who may collect signs the children in with a new family PIN", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.goto("/children");
  await page.getByRole("main").getByRole("table").getByRole("link", { name: /Samplewood/ }).first().click();
  await page.getByRole("link", { name: /family/i }).first().click();
  await page.waitForURL(/\/families\//);
  const numbers = (await page.getByText(/It works with these phone numbers/).textContent())!.match(/0800 000 \d{4}/g)!;
  await page.getByLabel("New PIN").fill("4826");
  await page.getByRole("button", { name: "Replace PIN" }).click();
  await expect(page.getByText("PIN saved")).toBeVisible();

  await change(page, "Kiosk");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Your phone number").fill(numbers.at(-1)!);
  await page.getByLabel("Your family PIN").fill("4826");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Hello" })).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Sign in" }).click();
  expect(await readCode(page)).toMatch(/^\d{4}$/);
});

test("a worker signs in for a parent, and only a leader can release without the code", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await change(page, /^Worker/);
  await page.goto("/sign-in");
  await page.getByLabel("Find a family").fill("0800 000 0001");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /Alex Samplewood/ }).click();
  await chooseEveryone(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Your pickup code")).toBeVisible();

  await page.goto(`${service}/pickup`);
  await expect(page.getByText("Waiting for the pickup code")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /without a code$/ })).toHaveCount(0);

  await change(page, /^HOD of Atrium/);
  await page.goto(`${service}/pickup`);
  await expect(page.getByText("Waiting for the pickup code")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Record pickup for/ })).toHaveCount(0);
  await page.getByRole("button", { name: /without a code$/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Who is collecting?").selectOption({ label: "Someone else" });
  await dialog.getByLabel("Their full name").fill("Robin Samplechild");
  await dialog.getByLabel("Reason").fill("Lost code, checked photo ID");
  await dialog.getByLabel("I have checked who this person is").check();
  await dialog.getByRole("button", { name: "Release without a code" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Waiting for the pickup code")).toHaveCount(1);
});

test("a pickup warning must be read before release", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await page.getByRole("button", { name: /^Mark .* present$/ }).first().waitFor();
  // The seeded child with a "do not release to" note is found by marking every child who has a care alert.
  for (const row of await page.getByRole("listitem").filter({ hasText: "Has allergies or care notes" }).all()) {
    await row.getByRole("button", { name: /^Mark .* present$/ }).click();
    await expect(row.getByText("Saved", { exact: true })).toBeVisible();
  }
  await page.goto(`${service}/pickup`);
  await page.getByRole("listitem").filter({ hasText: "Pickup warning" }).getByRole("button", { name: /^Record pickup/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Do not release to", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Loading the warning")).toHaveCount(0);
  await dialog.getByRole("radio").first().check();
  await dialog.getByRole("button", { name: "Confirm pickup" }).click();
  await expect(dialog).toHaveCount(0);
});

test("the code screen goes back to the start after 20 seconds", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.context().clearCookies();
  await page.clock.install();
  await signIn(page, "Ilorin", "Kiosk");
  await enterFamily(page);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Your pickup code")).toBeVisible();
  await page.clock.runFor(21_000);
  await expect(page.getByRole("heading", { name: "Welcome", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Your phone number")).toHaveValue("");
});
