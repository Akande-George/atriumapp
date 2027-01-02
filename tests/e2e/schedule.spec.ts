import { expect, expectAccessible, expectNoOverflow, openService, putOnDuty, signIn, test, WORKER } from "./helpers";

for (const width of [360, 768, 1280]) {
  test(`schedule and class report pages fit and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, "Ilorin", "Campus admin");
    const service = await openService(page);
    await putOnDuty(page, service, "Masterpiece 1");
    await putOnDuty(page, service, "Masterpiece 1", "Ilorin Worker 2");
    const id = service.split("/").at(-1);
    const check = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    };
    for (const path of ["/schedule", `/schedule/${id}`, `/schedule/${id}/edit`, `/services/${id}/class-reports`]) {
      await page.goto(path);
      await check();
    }
    await page.getByRole("link", { name: /^(View )?Masterpiece 1( |\d+ present|$)/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Masterpiece 1" })).toBeVisible();
    await check();
    await page.goto(`/schedule/${id}/edit`);
    await page.getByRole("button", { name: "Add a row" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectNoOverflow(page);
    await expectAccessible(page);
  });
}

test("an admin plans a service, joins two classes, and everyone can download it", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await expect(page.getByText("Nobody is on the schedule yet")).toBeVisible();
  await putOnDuty(page, service, "Masterpiece 1");
  await expect(page.getByText("Nobody is on the schedule yet")).toHaveCount(0);
  await putOnDuty(page, service, "Masterpiece 1", "Ilorin Worker 2");
  await page.getByRole("main").getByRole("link", { name: "Schedule", exact: true }).click();
  await page.getByRole("link", { name: "Change schedule" }).click();
  await page.getByRole("button", { name: "Make Ilorin Worker 2 the lead of Masterpiece 1" }).click();
  await expect(page.getByRole("button", { name: `Make ${WORKER} the lead of Masterpiece 1` })).toBeVisible();

  await page.getByRole("button", { name: "Edit row Masterpiece 1", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Masterpiece 2").check();
  await page.getByRole("dialog").getByRole("button", { name: "Save row" }).click();
  await expect(page.getByRole("heading", { name: "Masterpiece 1 and 2" })).toBeVisible();

  await page.getByLabel("Team", { exact: true }).fill("Team C");
  await page.getByLabel("Resumption time").fill("05:00");
  await page.getByLabel("Dress code").fill("White top");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Details saved")).toBeVisible();

  await signIn(page, "Ilorin", "Worker");
  await expect(page.getByRole("region", { name: "Your duties" })).toContainText("Masterpiece 1 and 2");
  await page.getByRole("region", { name: "Your duties" }).getByRole("link").click();
  await expect(page.getByText("Team C")).toBeVisible();
  await expect(page.getByRole("link", { name: "Change schedule" })).toHaveCount(0);
  const pdf = await page.request.get((await page.getByRole("link", { name: "Download PDF" }).getAttribute("href"))!);
  expect(pdf.headers()).toMatchObject({ "content-type": "application/pdf", "cache-control": "private, no-store" });
});

test("several people are searched for and added to a row together", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await putOnDuty(page, service, "Reception 1");
  await page.goto(`/schedule/${service.split("/").at(-1)}/edit`);
  const opener = page.getByRole("button", { name: "Add people to Masterpiece 1", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog");
  const search = dialog.getByLabel("Search workers");
  const person = (name: string) => dialog.getByRole("checkbox", { name: new RegExp(`^${name}(?!\\d)`) });
  await search.fill(WORKER);
  await expect(person(WORKER)).toBeDisabled();
  await search.fill("worker 3");
  await person("Ilorin Worker 3").check();
  await search.fill("worker 2");
  await person("Ilorin Worker 2").check();
  await expect(dialog.getByText("Chosen: Ilorin Worker 3, Ilorin Worker 2")).toBeVisible();
  await search.fill("nobody at all");
  await expect(dialog.getByText("Nobody has that name.")).toBeVisible();
  await search.fill("");
  await expect(dialog.getByRole("button", { name: "Add 2 people" })).toBeInViewport();
  await expectNoOverflow(page);
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Add 2 people" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeVisible();
  await expect(page.getByRole("button", { name: "Take Ilorin Worker 3 off Masterpiece 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make Ilorin Worker 2 the lead of Masterpiece 1" })).toBeVisible();
});

test("one schedule is used for several services in one step", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page, "Ilorin", "Campus admin");
  const first = await openService(page);
  await putOnDuty(page, first, "Masterpiece 1");
  const others = [];
  for (const name of ["Second service", "Third service"]) {
    await page.goto("/services");
    await page.getByRole("button", { name: "Open a service" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill(name);
    await page.getByRole("dialog").getByLabel("Start time").fill("23:00");
    await page.getByRole("button", { name: "Open service", exact: true }).click();
    await page.waitForURL(/\/services\/[0-9a-f-]{36}$/);
    others.push(page.url().split("/").at(-1));
  }
  await page.goto(`/schedule/${first.split("/").at(-1)}/edit`);
  await page.getByRole("button", { name: "Use for other services" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Copy schedule" }).click();
  await expect(dialog.getByText("Choose at least one service.")).toBeVisible();
  await dialog.getByLabel(/^Second service/).check();
  await dialog.getByLabel(/^Third service/).check();
  await expectNoOverflow(page);
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Copy schedule" }).click();
  await expect(page.getByText("Schedule copied")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  for (const id of others) {
    await page.goto(`/schedule/${id}`);
    await expect(page.getByText(WORKER)).toBeVisible();
  }
});

test("someone serving at two services sees both duties, and today's are marked", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await putOnDuty(page, await openService(page), "Masterpiece 1");
  await page.goto("/services");
  await page.getByRole("button", { name: "Open a service" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Second service");
  await page.getByRole("dialog").getByLabel("Start time").fill("23:00");
  await page.getByRole("button", { name: "Open service", exact: true }).click();
  await page.waitForURL(/\/services\/[0-9a-f-]{36}$/);
  await putOnDuty(page, page.url(), "Reception 1");

  await signIn(page, "Ilorin", "Worker");
  const duties = page.getByRole("region", { name: "Your duties" });
  await expect(duties).toContainText("Masterpiece 1");
  await expect(duties).toContainText("Reception 1");
  await expect(duties.getByText("Today", { exact: true })).toHaveCount(2);
});

test.describe("class reports", () => {
  test.use({ expectedErrors: [/403|404/] });

  test("a worker writes one for a class, and another campus cannot open it", async ({ page }) => {
    await signIn(page, "Ilorin", "Campus admin");
    const service = await openService(page);
    await putOnDuty(page, service, "Masterpiece 1");
    await signIn(page, "Ilorin", "Worker");
    await page.goto(service);
    await page.getByRole("listitem").filter({ hasText: "Masterpiece 1" }).getByRole("button", { name: /^Mark .* present$/ }).first().click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Class reports" }).click();
    await page.getByRole("link", { name: /^(View )?Masterpiece 1( |\d+ present|$)/ }).click();
    await expect(page.getByText(/^1: /)).toBeVisible();
    await expect(page.getByText(/Do not write health/)).toBeVisible();
    await page.getByLabel("Lesson taught or activities carried out").fill("The good shepherd");
    await page.getByLabel("Items to replace").fill("Two crayon boxes");
    await page.getByRole("button", { name: "Save report" }).click();
    await expect(page.getByText(/^Last saved by/)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Items to replace")).toHaveValue("Two crayon boxes");
    const file = (await page.getByRole("link", { name: "Download PDF" }).getAttribute("href"))!;
    const report = page.url();
    const pdf = await page.request.get(file);
    expect(pdf.headers()).toMatchObject({ "content-type": "application/pdf", "cache-control": "private, no-store" });

    await signIn(page, "Lagos (Maryland)", "Worker");
    await page.goto(report);
    await expect(page.getByRole("heading", { name: "We could not find that" })).toBeVisible();
    expect((await page.request.get(file)).status()).toBe(404);
    await page.context().clearCookies();
    expect((await page.request.get(file)).status()).toBe(401);
  });
});

test("a search button lines up with its box, not with the words under it", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await openService(page);
  await page.goto("/sign-in");
  const middle = async (role: "textbox" | "button", name: string) => {
    const box = (await page.getByRole(role, { name, exact: true }).boundingBox())!;
    return box.y + box.height / 2;
  };
  expect(Math.abs((await middle("textbox", "Find a family")) - (await middle("button", "Search")))).toBeLessThan(1);
});

test("a worker writes the class report from the link, without signing in", async ({ page, browser }) => {
  await signIn(page, "Ilorin", "Campus admin");
  const service = await openService(page);
  await putOnDuty(page, service, "Masterpiece 1");
  await page.goto("/workers");
  await page.getByRole("searchbox").fill(WORKER);
  await page.getByRole("link", { name: `View ${WORKER}`, exact: true }).click();
  const number = (await page.getByRole("link", { name: `Call ${WORKER}`, exact: true }).getAttribute("href"))!.replace("tel:", "");
  await page.goto(`${service}/class-reports`);
  await page.getByRole("button", { name: "Link for workers" }).click();
  await expectAccessible(page);
  const address = (await page.getByRole("dialog").getByText(/\/class-report\//).innerText()).trim();

  const phone = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  const check = async () => {
    await expectNoOverflow(phone);
    await expectAccessible(phone);
  };
  const enter = async (typed: string) => {
    await phone.getByLabel("Your phone number").fill(typed);
    await phone.getByRole("button", { name: "Continue" }).click();
  };
  await phone.goto(address);
  await expect(phone.getByRole("heading", { name: "Class report" })).toBeVisible();
  await enter("0800 555 0099");
  await expect(phone.getByText(/No active worker in this campus has this number/)).toBeVisible();
  await check();
  await enter(number);
  await expect(phone.getByRole("heading", { name: WORKER })).toBeVisible();
  await expect(phone.getByText("You are on the schedule: Masterpiece 1.")).toBeVisible();
  await expect(phone.getByLabel("Class", { exact: true }).locator("option:checked")).toHaveText("Masterpiece 1");
  await check();
  await phone.getByLabel("Lesson taught or activities carried out").fill("The good shepherd");
  await phone.getByRole("button", { name: "Save report" }).click();
  await expect(phone.getByText("The report for Masterpiece 1 is saved.")).toBeVisible();
  await check();
  await phone.getByRole("button", { name: "Write for another class" }).click();
  await expect(phone.getByText("Masterpiece 1 has a report already. Sign in to change it.")).toBeVisible();
  await phone.goto(`${address}x`);
  await expect(phone.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await phone.context().close();

  await page.goto(`${service}/class-reports`);
  await page.getByRole("link", { name: /^(View )?Masterpiece 1( |\d+ present|$)/ }).click();
  await expect(page.getByText(new RegExp(`Last saved by ${WORKER}`))).toBeVisible();
  await expect(page.getByLabel("Lesson taught or activities carried out")).toHaveValue("The good shepherd");
});
