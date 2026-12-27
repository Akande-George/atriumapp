import type { Browser, Page } from "@playwright/test";
import jsQR from "jsqr";
import { expect, expectAccessible, expectNoOverflow, openService, signIn, test, type RoleName } from "./helpers";

const KIOSK_SIZES = [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
];
const change = async (page: Page, role: RoleName) => {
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
  await page.getByRole("button", { name: "Use a pickup code" }).click();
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

test("a parent who is collecting sees the announcements for parents, at the kiosk and on their phone", async ({ page, browser }) => {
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
  await enterFamily(phone);
  await chooseEveryone(phone);
  await phone.getByRole("button", { name: "Sign in" }).click();
  const code = await readCode(phone);

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByRole("button", { name: "Collect children" }).click();
  await expect(page.getByText("Test parents meeting")).toHaveCount(0);
  await page.getByRole("button", { name: "Use a pickup code" }).click();
  await page.getByLabel("Your pickup code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Test parents meeting" })).toBeVisible();
  await expect(page.getByText("Test workers only")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Done" })).toBeInViewport();
  await expectNoOverflow(page);
  await expectAccessible(page);

  await phone.reload();
  await expect(phone.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();
  await expect(phone.getByRole("heading", { name: "Test parents meeting" })).toBeVisible();
  await expect(phone.getByText("Test workers only")).toHaveCount(0);
  await expectNoOverflow(phone);
  await expectAccessible(phone);
  await phone.context().close();
});

test("a new family sets its own first PIN with the code from the desk, then signs in with it", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  const register = async (firstName: string, phone: string) => {
    await page.goto("/children/register");
    await page.getByLabel("First name").fill(firstName);
    await page.getByLabel("Last name").fill("Mockperson");
    await page.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 5}-01-01`);
    await page.getByLabel("Parent name").fill(`Parent of ${firstName}`);
    await page.getByLabel("Parent phone").fill(phone);
    await page.getByLabel(/The parent agrees/).check();
    await page.getByRole("button", { name: "Register child" }).click();
    await expect(page.getByRole("heading", { name: `${firstName} Mockperson` })).toBeVisible();
    await page.goto("/sign-in");
    await page.getByLabel("Find a family").fill(phone);
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("button", { name: new RegExp(`Parent of ${firstName}`) }).click();
    await expect(page.getByText(/The parent can choose one at the kiosk/)).toBeVisible();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    return readCode(page);
  };
  const setPin = async (screen: Page, phone: string, code: string) => {
    await screen.getByRole("button", { name: "Set my family PIN" }).click();
    await expect(screen.getByRole("heading", { name: "Set your family PIN" })).toBeVisible();
    await expectNoOverflow(screen);
    await expectAccessible(screen);
    await screen.getByLabel("Your phone number").fill(phone);
    await screen.getByLabel("Today's pickup code").fill(code);
    await screen.getByLabel("Choose a 4-digit PIN").fill("4826");
    await screen.getByLabel("Type the PIN again").fill("4827");
    await expect(screen.getByText("The two PINs are not the same.")).toBeVisible();
    await expect(screen.getByRole("button", { name: "Save PIN" })).toBeDisabled();
    await screen.getByLabel("Type the PIN again").fill("4826");
    await screen.getByRole("button", { name: "Save PIN" }).click();
  };
  const [first, second] = ["0800 555 0011", "0800 555 0012"];
  const firstCode = await register("Zuri", first);
  const secondCode = await register("Kito", second);

  await change(page, "Kiosk");
  await setPin(page, second, firstCode);
  await expect(page.getByText("That phone number and pickup code do not match.")).toBeVisible();
  await page.getByLabel("Your phone number").fill(first);
  await page.getByRole("button", { name: "Save PIN" }).click();
  await expect(page.getByRole("heading", { name: "Your PIN is saved" })).toBeVisible();
  await expectAccessible(page);
  expect(page.url()).toMatch(/\/kiosk$/);
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Your phone number").fill(first);
  await page.getByLabel("Your family PIN").fill("4826");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Hello" })).toBeVisible();
  await expect(page.getByText("Zuri")).toBeVisible();

  await page.reload();
  const phone = await scan(page, browser);
  await setPin(phone, second, secondCode);
  await expect(phone.getByRole("heading", { name: "Your PIN is saved" })).toBeVisible();
  await phone.context().close();
});

test("a first-time parent signs children out with a phone number, and registers them on the way", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await change(page, "Kiosk");
  const enterPhone = async (screen: Page, number: string) => {
    await screen.getByRole("button", { name: "Collect children" }).click();
    await screen.getByLabel("Your phone number").fill(number);
    await screen.getByRole("button", { name: "Continue" }).click();
  };
  const fillChild = async (screen: Page, group: string, firstName: string) => {
    const box = screen.getByRole("group", { name: group, exact: true });
    await box.getByLabel("First name").fill(firstName);
    await box.getByLabel("Last name").fill("Mockperson");
    await box.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 5}-01-01`);
  };
  const told = (screen: Page) => expect(screen.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();

  await enterPhone(page, "0800 555 0021");
  await expect(page.getByRole("heading", { name: "Tell us about your children" })).toBeVisible();
  await page.getByRole("button", { name: "Save and collect" }).click();
  for (const message of ["Enter a first name.", "Enter your name.", "Choose who you are.", "We cannot save the details without this."]) {
    await expect(page.getByText(message)).toBeVisible();
  }
  await expectAccessible(page);
  await fillChild(page, "Child", "Zuri");
  await page.getByRole("button", { name: "Add another child" }).click();
  await fillChild(page, "Child 2", "Kito");
  await page.getByLabel("Your full name").fill("Robin Mockperson");
  const relation = page.getByLabel("Who are you to them?");
  const others = page.getByRole("heading", { name: /Who else may collect them/ });
  await expect(others).toHaveCount(0);
  for (const parent of ["Father", "Mother"]) {
    await relation.selectOption("Guardian");
    await expect(others).toHaveCount(0);
    await relation.selectOption(parent);
    await expect(others).toBeVisible();
  }
  await page.getByRole("button", { name: "Add someone who may collect" }).click();
  const person = page.getByRole("group", { name: "Person 1" });
  await person.getByLabel("Full name").fill("Sam Example");
  await person.getByLabel("Relationship to the children").fill("Uncle");
  await person.getByLabel("Phone number").fill("0800 555 0022");
  await page.getByLabel(/I agree that the church/).check();
  await expectNoOverflow(page);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Save and collect" }).click();
  await told(page);
  expect(page.url()).toMatch(/\/kiosk$/);
  await page.getByRole("button", { name: "Done" }).click();

  // On a phone: someone the parent sent, for another family.
  const phone = await scan(page, browser);
  await enterPhone(phone, "0800 555 0024");
  await fillChild(phone, "Child", "Nia");
  await phone.getByLabel("Your full name").fill("Lee Example");
  await phone.getByLabel("Who are you to them?").selectOption("pickup");
  await expect(phone.getByText("Who else may collect them?")).toHaveCount(0);
  await phone.getByLabel("How do you know the family?").fill("Driver");
  await phone.getByLabel("Parent's full name").fill("Alex Mockperson");
  await phone.getByLabel("Parent's phone number").fill("0800 555 0025");
  await phone.getByLabel(/The parent agrees/).check();
  await expectNoOverflow(phone);
  await expectAccessible(phone);
  await phone.getByRole("button", { name: "Save and collect" }).click();
  await told(phone);
  await phone.context().close();

  // The number is known now, so the form does not come back. No names are shown.
  await enterPhone(page, "0800 555 0022");
  await told(page);
  await expect(page.getByText("Zuri")).toHaveCount(0);

  await change(page, "Worker");
  await page.goto(`${service}/pickup`);
  await expect(page.getByText(/Family is here/)).toHaveCount(3);
  await page.getByRole("button", { name: "Record pickup for Zuri Mockperson" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /Robin Mockperson/ }).check();
  const confirm = dialog.getByRole("button", { name: "Confirm pickup" });
  await expect(confirm).toBeDisabled();
  await expectAccessible(page);
  await dialog.getByLabel("I have checked who this person is").check();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/Family is here/)).toHaveCount(2);
});

test("a known family with nobody signed in can add a child, but not a person", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await change(page, "Kiosk");
  await page.getByRole("button", { name: "Collect children" }).click();
  await page.getByLabel("Your phone number").fill("0800 000 0001");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Nobody is waiting" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "My child is not registered yet" }).click();
  await expect(page.getByRole("heading", { name: "Add a child" })).toBeVisible();
  await expect(page.getByLabel("Who are you to them?")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add someone who may collect" })).toHaveCount(0);
  await expectNoOverflow(page);
  await expectAccessible(page);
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
  await change(page, "Worker");
  await page.goto("/sign-in");
  await page.getByLabel("Find a family").fill("0800 000 0001");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /Alex Samplewood/ }).click();
  await chooseEveryone(page);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Your pickup code")).toBeVisible();

  await page.goto(`${service}/pickup`);
  await expect(page.getByText("Waiting for the family")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /without a code$/ })).toHaveCount(0);

  await change(page, "HOD");
  await page.goto(`${service}/pickup`);
  await expect(page.getByText("Waiting for the family")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Record pickup for/ })).toHaveCount(0);
  await page.getByRole("button", { name: /without a code$/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Who is collecting?").selectOption({ label: "Someone else" });
  await dialog.getByLabel("Their full name").fill("Robin Samplechild");
  await dialog.getByLabel("Reason").fill("Lost code, checked photo ID");
  await dialog.getByLabel("I have checked who this person is").check();
  await dialog.getByRole("button", { name: "Release without a code" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Waiting for the family")).toHaveCount(1);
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

test("a parent scans the kiosk's code to sign in and to collect, on their own phone", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await change(page, "Kiosk");

  const phone = await scan(page, browser);
  await expect(phone.getByRole("heading", { name: "Welcome" })).toBeVisible();
  await expectNoOverflow(phone);
  await expectAccessible(phone);
  await enterFamily(phone);
  await chooseEveryone(phone);
  await phone.getByRole("button", { name: "Sign in" }).click();
  const code = await readCode(phone);
  expect(code).toMatch(/^\d{4}$/);
  await expect(phone.getByRole("listitem")).toHaveCount(2);
  await expectNoOverflow(phone);
  await expectAccessible(phone);

  // The scan gives the phone nothing else in the app.
  for (const address of ["/kiosk", "/children", service]) {
    await phone.goto(new URL(address, page.url()).href);
    await expect(phone).toHaveURL(/\/login$/);
  }

  await phone.goto(new URL("/scan", page.url()).href);
  await expect(phone.getByText(code, { exact: true })).toBeVisible();
  // Twenty minutes later the scan has ended, but the phone still knows the family.
  await phone.context().clearCookies({ name: "atrium_visit" });
  await phone.reload();
  await expect(phone.getByText(code, { exact: true })).toBeVisible();
  await expect(phone.getByRole("button", { name: "Collect my children" })).toHaveCount(0);

  await page.reload();
  await scan(page, browser, phone);
  await phone.getByRole("button", { name: "Collect my children" }).click();
  await expect(phone.getByRole("heading", { name: "We have told the teacher" })).toBeVisible();
  await expectAccessible(phone);

  await change(page, "Campus admin");
  await page.goto(`${service}/pickup`);
  await expect(page.getByText("Family is here").first()).toBeVisible();

  await phone.getByRole("button", { name: "Not your phone? Clear these details" }).click();
  await expect(phone.getByRole("heading", { name: "Scan the code at the door" })).toBeVisible();
  await expect(phone.getByText(code, { exact: true })).toHaveCount(0);
  await phone.context().close();
});

test("the kiosk's code is large and on the right, or under the buttons on a narrow screen", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await change(page, "Kiosk");
  const code = page.getByRole("img", { name: /QR code/ });
  const buttons = page.getByRole("button", { name: "Collect children" });
  const sizes = [
    { width: 1280, height: 720, least: 400, beside: true },
    { width: 1024, height: 768, least: 380, beside: true },
    { width: 768, height: 1024, least: 300, beside: true },
    { width: 360, height: 740, least: 280, beside: false },
  ];
  for (const { width, height, least, beside } of sizes) {
    await page.setViewportSize({ width, height });
    const [picture, button] = [(await code.boundingBox())!, (await buttons.boundingBox())!];
    expect(picture.width).toBeGreaterThanOrEqual(least);
    if (beside) {
      expect(picture.x).toBeGreaterThan(button.x + button.width);
      expect(picture.y + picture.height).toBeLessThanOrEqual(height);
    } else expect(picture.y).toBeGreaterThan(button.y + button.height);
    await expectNoOverflow(page);
    await expectAccessible(page);
  }
});

test("a phone that has not scanned, or has an old code, is told what to do", async ({ page }) => {
  await page.goto("/scan/not-a-real-code");
  await expect(page).toHaveURL(/\/scan$/);
  await expect(page.getByRole("heading", { name: "Scan the code at the door" })).toBeVisible();
  await expectNoOverflow(page);
  await expectAccessible(page);
});
