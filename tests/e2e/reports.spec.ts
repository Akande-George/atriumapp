import type { Page } from "@playwright/test";
import { expect, expectAccessible, expectNoOverflow, signIn, test } from "./helpers";

/** Reads the words out of a PDF, which works only when the text can be selected. */
async function readPdf(page: Page, url: string) {
  const response = await page.request.get(url);
  expect(response.status()).toBe(200);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({ data: new Uint8Array(await response.body()), verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const sheet = await pdf.getPage(number);
    const { items } = await sheet.getTextContent();
    pages.push(items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " "));
    const [, , width, height] = sheet.view;
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);
  }
  for (const [index, words] of pages.entries()) {
    expect(words).toContain(`Page ${index + 1} of ${pages.length}`);
    expect(words).toMatch(/Generated \d+ \w+ \d{4}/);
  }
  return { pages, name: response.headers()["content-disposition"] };
}

for (const width of [360, 768, 1280]) {
  test(`report pages fit and are accessible at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 800 });
    const check = async (url: string) => {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
    };
    await signIn(page, "Ilorin", "Campus admin");
    for (const url of ["/dashboard", "/reports", "/reports?view=children", "/reports?view=absentees"]) await check(url);
    await page.goto("/reports");
    const link = await page.getByRole("link", { name: /^Report for/ }).first().getAttribute("href");
    await check(link!);
    await check(`${link}?edit=1`);
    await signIn(page, "All campuses", "Head admin");
    for (const url of ["/dashboard", "/reports", "/reports/overall"]) await check(url);
    await page.getByRole("button", { name: "Start the overall report" }).click();
    await page.waitForURL(/\/reports\/overall\/[0-9a-f-]{36}$/);
    await expectNoOverflow(page);
    await expectAccessible(page);
  });
}

test("a campus writes, submits, downloads and corrects its report", async ({ page }) => {
  await signIn(page, "Manchester", /^HOD of Atrium/);
  await page.goto("/reports");
  await page.getByRole("link", { name: /^Report for/ }).first().click();
  await expect(page.getByText("Do not write children's names")).toBeVisible();
  await page.getByLabel("Highlights").fill("Call 0700 900 0123 0");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Take out the phone number")).toBeVisible();
  await page.getByLabel("Highlights").fill("Ẹ ṣé, the children sang well.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved")).toBeVisible();
  const url = page.url();

  await signIn(page, "Manchester", /^Worker/);
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "This report is not ready yet" })).toBeVisible();
  await expect(page.getByLabel("Highlights")).toHaveCount(0);

  await signIn(page, "Manchester", "Campus admin");
  await page.goto(url);
  await expect(page.getByLabel("Highlights")).toHaveValue("Ẹ ṣé, the children sang well.");
  await page.getByRole("button", { name: "Submit report" }).click();
  await page.getByRole("button", { name: "Yes, submit" }).click();
  const link = page.getByRole("link", { name: "Download PDF" });
  await expect(link).toBeVisible();
  const first = (await link.getAttribute("href"))!;
  const { pages, name } = await readPdf(page, first);
  expect(name).toMatch(/Atrium-Manchester-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(pages[0]).toContain("Children present");
  expect(pages.join(" ").normalize("NFC")).toContain("Ẹ ṣé, the children sang well.");

  await page.getByRole("link", { name: "Correct this report" }).click();
  await page.getByLabel("Needs").fill("More chairs");
  await page.getByRole("button", { name: "Submit revised report" }).click();
  await page.getByRole("button", { name: "Yes, submit" }).click();
  await expect(page.getByText(/^Revised \d/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Download version 1" })).toHaveAttribute("href", first);

  // Another campus cannot open it, even with the address.
  await signIn(page, "Ilorin", "Campus admin");
  expect((await page.request.get(first)).status()).toBe(404);
  await page.context().clearCookies();
  expect((await page.request.get(first)).status()).toBe(401);
});

test("the overall report says who is included, and never names a child", async ({ page }) => {
  await signIn(page, "All campuses", "Head admin");
  await page.goto("/children");
  const names = await page.locator("tbody tr td:first-child, tbody tr th:first-child").allInnerTexts();
  await page.goto("/reports/overall");
  await expect(page.getByText("2 of 8 campuses")).toBeVisible();
  await page.getByRole("button", { name: "Start the overall report" }).click();
  await page.getByLabel("Opening note").fill("Thank you to every worker.");
  await page.getByRole("button", { name: "Finish report" }).click();
  await page.getByRole("button", { name: "Yes, finish it" }).click();
  const link = page.getByRole("link", { name: "Download PDF" });
  await expect(link).toBeVisible();
  const { pages, name } = await readPdf(page, (await link.getAttribute("href"))!);
  expect(name).toMatch(/Atrium-All-Campuses-\d{4}-W\d{2}\.pdf$/);
  expect(pages[0]).toContain("2 of 8 campuses are included");
  expect(pages[0]).toContain("Not submitted");
  expect(pages[0]).toContain("Thank you to every worker.");
  const text = pages.join(" ");
  expect(names.length).toBeGreaterThan(5);
  for (const child of names) expect(text).not.toContain(child.split("\n").find((line) => line.includes(" ")) ?? child);
});

test("sharing without a share menu downloads the PDF and shows words to copy", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/reports");
  await page.getByRole("link", { name: /^Report for/ }).first().click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^Atrium-Ilorin-.*\.pdf$/);
  await expect(page.getByRole("dialog").getByText(/Children present: \d+/)).toBeVisible();
});

test("reports are filtered and exported", async ({ page }) => {
  await signIn(page, "Ilorin", "Campus admin");
  await page.goto("/reports?view=children");
  await page.getByLabel("Class").selectOption({ label: "Masterpiece 1" });
  await page.getByRole("button", { name: "Show" }).click();
  await page.waitForURL(/class=[0-9a-f-]{36}/);
  await expect(page.locator("tbody tr").first()).toContainText("Masterpiece 1");
  await expect(page.locator("tbody tr").filter({ hasText: "Masterpiece 2" })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^atrium-children-.*\.csv$/);
});
