import type { Browser, Page } from "@playwright/test";
import jsQR from "jsqr";
import { expect, expectAccessible, expectNoOverflow, openService, signIn, test, type RoleName } from "./helpers";

const FAMILY = "0800 000 0001";
const SECOND_FAMILY = "0800 000 0002";
const change = async (page: Page, role: RoleName) => {
  await page.context().clearCookies();
  await signIn(page, "Ilorin", role);
};
/** Opens a service, leaves the kiosk on the screen and returns the address of the service. */
async function openKiosk(page: Page): Promise<string> {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await change(page, "Kiosk");
  return service;
}
async function enterPhone(phone: Page, number: string) {
  await phone.getByLabel("Your phone number").fill(number);
  await phone.getByRole("button", { name: "Continue" }).click();
}
async function chooseEveryone(page: Page) {
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
}
const fillChild = async (screen: Page, group: string, firstName: string) => {
  const box = screen.getByRole("group", { name: group, exact: true });
  await box.getByLabel("First name").fill(firstName);
  await box.getByLabel("Last name").fill("Mockperson");
  await box.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 5}-01-01`);
};
/** The pickup code on the screen. */
const codeOn = async (screen: Page) => (await screen.getByText(/^\d{4}$/).innerText()).trim();
/** Returns the pickup code. */
async function signInFamily(phone: Page, number: string): Promise<string> {
  await enterPhone(phone, number);
  await expect(phone.getByRole("heading", { name: "Your children" })).toBeVisible();
  for (const box of await phone.getByRole("checkbox").all()) await box.check();
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("heading", { name: "Signed in" })).toBeVisible();
  const code = await codeOn(phone);
  await phone.getByRole("button", { name: "Done" }).click();
  return code;
}
async function receive(phone: Page, code: string) {
  await phone.getByRole("button", { name: "I have a pickup code" }).click();
  await phone.getByLabel("Pickup code").fill(code);
  await phone.getByRole("button", { name: "Receive children" }).click();
  await expect(phone.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();
}
const check = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoOverflow(page);
  await expectAccessible(page);
};

/** Reads the QR code from the kiosk's screen as a camera would, and opens it on a parent's phone. */
async function scan(kiosk: Page, browser: Browser, phone?: Page): Promise<Page> {
  const picture = await kiosk.getByRole("img", { name: /QR code/ }).evaluate(async (svg) => {
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    image.width = image.height = 480;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, 480, 480);
    return [...context.getImageData(0, 0, 480, 480).data];
  });
  const address = jsQR(new Uint8ClampedArray(picture), 480, 480)!.data;
  const page = phone ?? (await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage());
  await page.goto(address);
  await page.waitForURL(/\/scan$/);
  return page;
}

test("the kiosk shows only a large code, whole on every screen", async ({ page }) => {
  await signIn(page, "Ilorin", "Kiosk");
  await expect(page.getByText("Sign-in is not open right now.")).toBeVisible();
  await check(page);
  await change(page, "Campus admin");
  await openService(page);
  await change(page, "Kiosk");
  const code = page.getByRole("img", { name: /QR code/ });
  const sizes = [
    { width: 1280, height: 720, least: 400 },
    { width: 1024, height: 768, least: 420 },
    { width: 768, height: 1024, least: 500 },
    { width: 360, height: 740, least: 280 },
  ];
  for (const { width, height, least } of sizes) {
    await page.setViewportSize({ width, height });
    const box = (await code.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(least);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    // Nothing to type or choose here. Only closing the kiosk.
    await expect(page.getByRole("button")).toHaveText(["Close kiosk"]);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await check(page);
  }
});

test("a parent signs in with a phone number, and collects with the code this phone was given", async ({ page, browser }) => {
  const service = await openKiosk(page);
  const phone = await scan(page, browser);
  await expect(phone.getByLabel("Your phone number")).toHaveValue("");
  await check(phone);
  await enterPhone(phone, FAMILY);
  await expect(phone.getByRole("heading", { name: "Your children" })).toBeVisible();
  await expect(phone.getByText("Samplewood")).toHaveCount(0);
  await expect(phone.getByRole("button", { name: "Receive children" })).toHaveCount(0);
  await expect(phone.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  // One child now. The other comes later.
  await phone.getByRole("checkbox").first().check();
  await check(phone);
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("heading", { name: "Signed in" })).toBeVisible();
  const code = await codeOn(phone);
  await check(phone);
  // The code is never in the address.
  expect(phone.url()).toMatch(/\/scan$/);

  // Later the phone scans again. It still knows the number and the code.
  await page.reload();
  await scan(page, browser, phone);
  await expect(phone.getByLabel("Your phone number")).toHaveValue(FAMILY);
  // A phone number alone no longer collects anyone.
  await phone.getByRole("button", { name: "Continue" }).click();
  await expect(phone.getByText(/^To collect, use the pickup code/)).toBeVisible();
  await expect(phone.getByRole("button", { name: "Receive children" })).toHaveCount(0);
  await expect(phone.getByRole("checkbox")).toHaveCount(1);
  await check(phone);
  await phone.reload();
  await expect(phone.getByText(code, { exact: true })).toBeVisible();
  await check(phone);
  for (const button of await phone.getByRole("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(344);
  }
  await phone.getByRole("button", { name: "Receive children" }).click();
  await expect(phone.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();
  await check(phone);
  await phone.getByRole("button", { name: "Done" }).click();
  await phone.reload();
  await expect(phone.getByText("The teacher knows you are here")).toBeVisible();
  await expect(phone.getByRole("button", { name: "Receive children" })).toHaveCount(0);

  // A borrowed phone forgets the number.
  await phone.getByRole("button", { name: "Continue" }).click();
  await phone.getByRole("button", { name: /Use another number/ }).click();
  await expect(phone.getByLabel("Your phone number")).toHaveValue("");
  await phone.reload();
  await expect(phone.getByLabel("Your phone number")).toHaveValue("");
  await phone.context().close();

  await change(page, "Campus admin");
  await page.goto(`${service}/pickup`);
  await expect(page.getByText(/Family is here/)).toHaveCount(1);
});

test("a scan opens nothing else in the app, and ends", async ({ page, browser }) => {
  const service = await openKiosk(page);
  const phone = await scan(page, browser);
  await signInFamily(phone, FAMILY);
  // The scan gives the phone nothing else in the app.
  for (const address of ["/kiosk", "/children", service]) {
    await phone.goto(new URL(address, page.url()).href);
    await expect(phone).toHaveURL(/\/login$/);
  }
  // Twenty minutes later the scan has ended.
  await phone.context().clearCookies({ name: "atrium_visit" });
  await phone.goto(new URL("/scan", page.url()).href);
  await expect(phone.getByRole("heading", { name: "Scan the code at the door" })).toBeVisible();
  await phone.context().close();
});

test("a worker signs out several children together, from two families", async ({ page, browser }) => {
  const service = await openKiosk(page);
  const phone = await scan(page, browser);
  const codes: string[] = [];
  for (const number of [FAMILY, SECOND_FAMILY]) codes.push(await signInFamily(phone, number));
  for (const code of codes) {
    await receive(phone, code);
    await phone.getByRole("button", { name: "Done" }).click();
  }
  await phone.context().close();

  await change(page, "Worker");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${service}/pickup`);
  const boxes = page.getByRole("checkbox", { name: /^Choose / });
  await expect(boxes.first()).toBeVisible();
  const total = await boxes.count();
  expect(total).toBeGreaterThan(2);
  await page.getByRole("checkbox", { name: `Select all ${total}` }).check();
  await expect(page.getByText(`${total} chosen`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Already gone home" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Sign out ${total} children` })).toBeInViewport();
  await check(page);
  await page.getByRole("button", { name: `Sign out ${total} children` }).click();

  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: `Sign out ${total} children` });
  const groups = dialog.getByRole("group", { name: /^Collecting / });
  await expect(groups).toHaveCount(2);
  // There is nobody to choose. The worker checks each person who signed the children in.
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await groups.nth(0).getByLabel("I have checked that this is the same person").check();
  await expect(confirm).toBeDisabled();
  await groups.nth(1).getByLabel("I have checked that this is the same person").check();
  await expectAccessible(page);
  await expect(dialog.getByText("Loading the warning")).toHaveCount(0);
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Everyone has been collected" })).toBeVisible();
});

test("a leader signs out everyone who has already gone home, in one step", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  const marks = page.getByRole("button", { name: /^Mark .* present$/ });
  for (let count = 1; count <= 3; count++) {
    await marks.first().click();
    await expect(page.getByText("Saved", { exact: true })).toHaveCount(count);
  }
  await change(page, "HOD");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${service}/pickup`);
  await page.getByRole("checkbox", { name: "Select all 3" }).check();
  await check(page);
  await page.getByRole("button", { name: "Already gone home" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await expect(dialog.getByText("Loading the warning")).toHaveCount(0);
  const confirm = dialog.getByRole("button", { name: "Sign out 3 children" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/have left safely/).check();
  await expectAccessible(page);
  await confirm.click();
  await expect(page.getByRole("heading", { name: "Everyone has been collected" })).toBeVisible();
});

test("a parent who is receiving children sees the announcements for parents", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  for (const [audience, title] of [["parents", "Test parents meeting"], ["workers", "Test workers only"]]) {
    await page.goto("/announcements/new");
    await page.getByLabel("Who is it for?").selectOption(audience);
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Message").fill("Please stay behind for ten minutes.");
    await page.getByRole("button", { name: "Publish" }).click();
    await page.waitForURL(/\/announcements$/);
  }
  await change(page, "Kiosk");
  const phone = await scan(page, browser);
  const code = await signInFamily(phone, FAMILY);
  await expect(phone.getByText("Test parents meeting")).toHaveCount(0);
  await receive(phone, code);
  await expect(phone.getByRole("heading", { name: "Test parents meeting" })).toBeVisible();
  await expect(phone.getByText("Test workers only")).toHaveCount(0);
  await check(phone);
  await phone.context().close();
});

test("a new family registers on the phone, signs in and is received", async ({ page, browser }) => {
  const service = await openKiosk(page);
  const phone = await scan(page, browser);
  await enterPhone(phone, "0800 555 0021");
  await expect(phone.getByRole("heading", { name: "Tell us about your children" })).toBeVisible();
  await phone.getByRole("button", { name: "Save and continue" }).click();
  for (const message of ["Enter a first name.", "Enter your name.", "Choose who you are.", "We cannot save the details without this."]) {
    await expect(phone.getByText(message)).toBeVisible();
  }
  await check(phone);
  await fillChild(phone, "Child", "Zuri");
  await phone.getByRole("button", { name: "Add another child" }).click();
  await fillChild(phone, "Child 2", "Kito");
  await phone.getByLabel("Your full name").fill("Robin Mockperson");
  const relation = phone.getByLabel("Who are you to them?");
  const others = phone.getByRole("heading", { name: /Who else may collect them/ });
  await expect(others).toHaveCount(0);
  for (const parent of ["Father", "Mother"]) {
    await relation.selectOption("Guardian");
    await expect(others).toHaveCount(0);
    await relation.selectOption(parent);
    await expect(others).toBeVisible();
  }
  await phone.getByRole("button", { name: "Add someone who may collect" }).click();
  const person = phone.getByRole("group", { name: "Person 1" });
  await person.getByLabel("Full name").fill("Sam Example");
  await person.getByLabel("Relationship to the children").fill("Uncle");
  await person.getByLabel("Phone number").fill("0800 555 0022");
  await phone.getByLabel(/I agree that the church/).check();
  await check(phone);
  await phone.getByRole("button", { name: "Save and continue" }).click();
  await expect(phone.getByRole("heading", { name: "Your children" })).toBeVisible();
  await chooseEveryone(phone);
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("heading", { name: "Signed in" })).toBeVisible();
  const code = await codeOn(phone);
  await phone.getByRole("button", { name: "Done" }).click();

  // Someone the parent sent, for another family, on the same phone.
  await enterPhone(phone, "0800 555 0024");
  await fillChild(phone, "Child", "Nia");
  await phone.getByLabel("Your full name").fill("Lee Example");
  await phone.getByLabel("Who are you to them?").selectOption("pickup");
  await expect(others).toHaveCount(0);
  await phone.getByLabel("How do you know the family?").fill("Driver");
  await phone.getByLabel("Parent's full name").fill("Alex Mockperson");
  await phone.getByLabel("Parent's phone number").fill("0800 555 0025");
  await phone.getByLabel(/The parent agrees/).check();
  await check(phone);
  await phone.getByRole("button", { name: "Save and continue" }).click();
  // The only child is chosen already.
  await expect(phone.getByRole("checkbox", { name: /Nia/ })).toBeChecked();
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await phone.getByRole("button", { name: "Done" }).click();

  await receive(phone, code);
  await phone.context().close();

  await change(page, "Worker");
  await page.goto(`${service}/pickup`);
  await expect(page.getByText(/Family is here/)).toHaveCount(2);
  for (const name of ["Zuri", "Kito"]) await page.getByRole("checkbox", { name: `Choose ${name} Mockperson` }).check();
  await page.getByRole("button", { name: "Sign out 2 children" }).click();
  const dialog = page.getByRole("dialog");
  // The uncle is on the list, but the mother signed them in.
  await expect(dialog.getByText("Robin Mockperson")).toBeVisible();
  await expect(dialog.getByText("Sam Example")).toHaveCount(0);
  const confirm = dialog.getByRole("button", { name: "Sign out 2 children" });
  await expect(confirm).toBeDisabled();
  await expectAccessible(page);
  await dialog.getByLabel("I have checked that this is the same person").check();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  // The other child waits for their own code.
  await expect(page.getByRole("button", { name: /^Record pickup for/ })).toHaveCount(0);
  await expect(page.getByText("Waiting for the code")).toHaveCount(1);
});

test("a first-timer gives a number first, and a known number shows the children instead", async ({ page, browser }) => {
  await openKiosk(page);
  const phone = await scan(page, browser);
  const link = phone.getByRole("button", { name: "First time here? Register your child" });
  await check(phone);
  await link.click();
  await expect(phone.getByRole("heading", { name: "Register your children" })).toBeVisible();
  await check(phone);
  await enterPhone(phone, FAMILY);
  await expect(phone.getByRole("heading", { name: "Your children" })).toBeVisible();
  await phone.getByRole("button", { name: "Use another number" }).click();
  // Going back keeps what was typed.
  await link.click();
  await phone.getByLabel("Your phone number").fill("0800 555 0031");
  await phone.getByRole("button", { name: "Back", exact: true }).click();
  await expect(phone.getByLabel("Your phone number")).toHaveValue("0800 555 0031");
  await link.click();
  await phone.getByRole("button", { name: "Continue" }).click();
  await expect(phone.getByRole("heading", { name: "Tell us about your children" })).toBeVisible();
  await fillChild(phone, "Child", "Ayo");
  await phone.getByLabel("Your full name").fill("Morgan Example");
  await phone.getByLabel("Who are you to them?").selectOption("Guardian");
  await phone.getByLabel(/I agree that the church/).check();
  await phone.getByRole("button", { name: "Save and continue" }).click();
  await expect(phone.getByRole("heading", { name: "Your children" })).toBeVisible();
  await expect(phone.getByRole("checkbox", { name: /Ayo/ })).toBeChecked();
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("heading", { name: "Signed in" })).toBeVisible();
  // The phone remembers the number typed in the form.
  await phone.reload();
  await expect(phone.getByLabel("Your phone number")).toHaveValue("0800 555 0031");
  await phone.context().close();
});

test("a known family can add a child on the phone, but not a person", async ({ page, browser }) => {
  await openKiosk(page);
  const phone = await scan(page, browser);
  await enterPhone(phone, FAMILY);
  await phone.getByRole("button", { name: "Add a child who is not registered" }).click();
  await expect(phone.getByRole("heading", { name: "Add a child" })).toBeVisible();
  await expect(phone.getByLabel("Who are you to them?")).toHaveCount(0);
  await expect(phone.getByRole("button", { name: "Add someone who may collect" })).toHaveCount(0);
  await check(phone);
  await phone.context().close();
});

test("someone who may collect signs the children in with their own number", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.goto("/children");
  await page.getByRole("main").getByRole("table").getByRole("link", { name: /Samplewood/ }).first().click();
  await page.getByRole("link", { name: /family/i }).first().click();
  await page.waitForURL(/\/families\//);
  await expect(page.getByRole("heading", { name: "Authorised pickup list" })).toBeVisible();
  const numbers = (await page.getByRole("main").innerText()).match(/0800 000 \d{4}/g)!;
  expect(new Set(numbers).size).toBeGreaterThan(1);
  await expect(page.getByText(/PIN/)).toHaveCount(0);

  await change(page, "Kiosk");
  const phone = await scan(page, browser);
  await signInFamily(phone, numbers.at(-1)!);
  await phone.context().close();
});

test("someone the parent sent signs the children in, and only they can collect", async ({ page, browser }) => {
  const service = await openKiosk(page);
  const phone = await scan(page, browser);
  await phone.getByRole("button", { name: "Bringing someone else's children?" }).click();
  await check(phone);
  await expect(phone.getByRole("button", { name: "Continue" })).toBeDisabled();
  await phone.getByLabel("The parent's phone number").fill("0800 555 9999");
  await phone.getByLabel("Your full name").fill("Sam Example");
  await phone.getByLabel("Your phone number").fill("0800 555 0041");
  await phone.getByRole("button", { name: "Continue" }).click();
  await expect(phone.getByText(/We do not know the parent's number/)).toBeVisible();
  await phone.getByLabel("The parent's phone number").fill(FAMILY);
  await phone.getByRole("button", { name: "Continue" }).click();
  await expect(phone.getByRole("heading", { name: "Choose the children" })).toBeVisible();
  await expect(phone.getByRole("button", { name: "Add a child who is not registered" })).toHaveCount(0);
  await chooseEveryone(phone);
  await check(phone);
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("heading", { name: "Signed in" })).toBeVisible();
  const code = await codeOn(phone);
  // The parent's number is not kept on this phone.
  await phone.reload();
  await expect(phone.getByLabel("Your phone number")).toHaveValue("");
  await expect(phone.getByText(code, { exact: true })).toBeVisible();
  await phone.context().close();

  // Their phone is off, so they tell the worker the code.
  await change(page, "Worker");
  await page.goto(`${service}/pickup`);
  await expect(page.getByText("Waiting for the code")).toHaveCount(2);
  await page.getByLabel("Pickup code").fill(code);
  await check(page);
  await page.getByRole("button", { name: "Enter code" }).click();
  await expect(page.getByText(/Family is here/)).toHaveCount(2);
  await page.getByRole("button", { name: /^Record pickup for/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Sam Example")).toBeVisible();
  await expect(dialog.getByText(/Not on the list/)).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await expectAccessible(page);
  await dialog.getByLabel("I have checked that this is the same person").check();
  await dialog.getByRole("button", { name: "Confirm pickup" }).click();
  await expect(page.getByText(/Family is here/)).toHaveCount(1);
});

test("with two services open, the parent says which one", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page, "First service");
  await openService(page, "Second service");
  await change(page, "Kiosk");
  const phone = await scan(page, browser);
  await enterPhone(phone, FAMILY);
  await phone.getByRole("checkbox").first().check();
  await expect(phone.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  await phone.getByLabel("Which service?").selectOption({ index: 2 });
  await phone.getByRole("checkbox").first().check();
  await check(phone);
  await phone.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(phone.getByRole("heading", { name: "Signed in" })).toBeVisible();
  await phone.context().close();
});

test("a worker signs in for a parent, and only a leader can release to someone not on the list", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await change(page, "Worker");
  await page.goto("/sign-in");
  await page.getByLabel("Find a family").fill("0800 000 0001");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /Alex Samplewood/ }).click();
  await chooseEveryone(page);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  await page.getByLabel("Who is bringing them?").selectOption({ label: "Someone else" });
  await page.getByLabel("Their full name").fill("Lee Example");
  await page.getByLabel("Their phone number").fill("0800 555 0042");
  await check(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(/^Signed in\. Give this code/)).toBeVisible();
  expect(await codeOn(page)).toMatch(/^\d{4}$/);
  await check(page);

  await page.goto(`${service}/pickup`);
  // A worker cannot go on without the code.
  await expect(page.getByText("Waiting for the code")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Record pickup for/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /without the code$/ })).toHaveCount(0);

  await change(page, "HOD");
  await page.goto(`${service}/pickup`);
  await page.getByRole("button", { name: /without the code$/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Who is collecting?").selectOption({ label: "Someone else" });
  await dialog.getByLabel("Their full name").fill("Robin Samplechild");
  await dialog.getByLabel("Reason").fill("Parent called, checked photo ID");
  await dialog.getByLabel("I have checked who this person is").check();
  await dialog.getByRole("button", { name: "Release child" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Waiting for the code")).toHaveCount(1);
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

test("a phone that has not scanned, or has an old code, is told what to do", async ({ page }) => {
  await page.goto("/scan/not-a-real-code");
  await expect(page).toHaveURL(/\/scan$/);
  await expect(page.getByRole("heading", { name: "Scan the code at the door" })).toBeVisible();
  await expectNoOverflow(page);
  await expectAccessible(page);
});

test("parents register from the link with no service open, and the second parent joins", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Worker");
  await page.goto("/children");
  await page.getByRole("button", { name: "Link for parents" }).click();
  await expectAccessible(page);
  const address = (await page.getByRole("dialog").getByText(/\/register\/ilorin$/).innerText()).trim();

  const phone = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  const fill = async (name: string, relation: string) => {
    await fillChild(phone, "Child", "Zuri");
    await phone.getByLabel("Your full name").fill(name);
    await phone.getByLabel("Who are you to them?").selectOption(relation);
    await phone.getByLabel(/I agree that the church/).check();
    await phone.getByRole("button", { name: "Save and continue" }).click();
  };
  await phone.goto(address);
  await check(phone);
  await enterPhone(phone, "0800 555 0051");
  await expect(phone.getByRole("option", { name: "Someone the parent sent" })).toHaveCount(0);
  await fill("Robin Mockperson", "Mother");
  await expect(phone.getByRole("heading", { name: "Registered", exact: true })).toBeVisible();
  await check(phone);

  // The same number again: first letters only, and another child can be added.
  await phone.reload();
  await expect(phone.getByLabel("Your phone number")).toHaveValue("0800 555 0051");
  await phone.getByRole("button", { name: "Continue" }).click();
  await expect(phone.getByText("1 child is registered with this phone number: Z.")).toBeVisible();
  await expect(phone.getByText("Zuri")).toHaveCount(0);
  await check(phone);
  await phone.getByRole("button", { name: "Add another child" }).click();
  await expect(phone.getByRole("heading", { name: "Add a child" })).toBeVisible();
  await phone.getByRole("button", { name: "Use another number" }).click();

  await enterPhone(phone, "0800 555 0052");
  await fill("Kim Mockperson", "Father");
  await expect(phone.getByRole("heading", { name: "Already registered" })).toBeVisible();
  await expect(phone.getByText(/Zuri Mockperson is registered already/)).toBeVisible();
  await check(phone);
  const joinPhone = phone.getByLabel("Phone number of the parent who registered them");
  await joinPhone.fill("0800 555 0059");
  await phone.getByRole("button", { name: "Yes, add me" }).click();
  await expect(phone.getByText(/That is not the number we have/)).toBeVisible();
  // Going back keeps the answers.
  await phone.getByRole("button", { name: "Back", exact: true }).click();
  await expect(phone.getByLabel("Your full name")).toHaveValue("Kim Mockperson");
  await phone.getByRole("button", { name: "Save and continue" }).click();
  await joinPhone.fill("0800 555 0051");
  await phone.getByRole("button", { name: "Yes, add me" }).click();
  await expect(phone.getByRole("heading", { name: "Registered", exact: true })).toBeVisible();

  await phone.goto(new URL("/register/nowhere", address).href);
  await expect(phone.getByRole("heading", { name: "Registration is not open here" })).toBeVisible();
  await phone.context().close();

  await page.goto("/children");
  const row = page.getByRole("main").getByRole("table").getByRole("link", { name: /Zuri Mockperson/ });
  await page.getByRole("searchbox").fill("Zuri Mockperson");
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(page.getByText("Kim Mockperson").first()).toBeVisible();
});
