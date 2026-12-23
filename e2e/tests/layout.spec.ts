import { test, expect } from "@playwright/test";
import { PASSWORD, createTutorViaApi, loginViaUi } from "./helpers";

test("menu vừa màn hình điện thoại", async ({ page, request }) => {
  // Gia sư là vai trò có nhiều mục menu nhất.
  const tutor = await createTutorViaApi(request);
  await page.setViewportSize({ width: 375, height: 812 });
  await loginViaUi(page, tutor.email, PASSWORD);

  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
