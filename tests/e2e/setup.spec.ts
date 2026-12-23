import { expect, test } from "./helpers";

test.use({ expectedErrors: [/404/] });

test("component preview does not exist in production", async ({ page }) => {
  const response = await page.goto("/dev/components");
  expect(response?.status()).toBe(404);
});
