import { test, expect, Page } from "@playwright/test";
import { API, createTutorViaApi, loginViaUi, PASSWORD, uniqueEmail } from "./helpers";

/** Những ô nhập không gắn với nhãn nào: bấm vào nhãn không nhảy vào ô, trình đọc màn hình không đọc được tên ô. */
const unnamedFields = (page: Page) =>
  page.locator("main").evaluate((main) =>
    [...main.querySelectorAll<HTMLInputElement>("input:not([type=hidden]), select, textarea")]
      .filter((el) => !el.labels?.length && !el.getAttribute("aria-label"))
      .map((el) => el.name || el.type),
  );

async function expectAllNamed(page: Page, path: string) {
  await expect(page.locator("main input, main select").first()).toBeVisible();
  const actual = await unnamedFields(page);
  console.log(`input: ${path} | expected: mọi ô đều có nhãn [] | actual: ${JSON.stringify(actual)}`);
  expect(actual).toEqual([]);
}

test("ô nhập ở trang công khai đều gắn với nhãn", async ({ page }) => {
  for (const path of ["/login", "/register", "/tutors"]) {
    await page.goto(path);
    await expectAllNamed(page, path);
  }
});

test("ô nhập ở trang của gia sư và form đặt lịch đều gắn với nhãn", async ({ page, request }) => {
  const tutor = await createTutorViaApi(request);
  await loginViaUi(page, tutor.email, PASSWORD);
  for (const path of ["/dashboard/profile", "/dashboard/availability"]) {
    await page.goto(path);
    await expectAllNamed(page, path);
  }

  const student = uniqueEmail("labels");
  await request.post(`${API}/api/auth/register`, {
    data: { email: student, password: PASSWORD, fullName: "Học viên xem form", role: "STUDENT" },
  });
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await loginViaUi(page, student, PASSWORD);
  await page.goto(`/tutors/${tutor.tutorProfileId}`);
  await page.getByRole("button", { name: "Đặt lịch" }).first().click();
  await expectAllNamed(page, "/tutors/[id] (form đặt lịch)");

  const dates = await page.getByLabel("Ngày").locator("option").allInnerTexts();
  console.log(`input: danh sách ngày đặt lịch | expected: dd/mm/yyyy như các trang khác | actual: ${dates.join(", ")}`);
  for (const date of dates) expect(date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
});

test("trang web có biểu tượng tab", async ({ page, request }) => {
  await page.goto("/");
  const links = page.locator('link[rel="icon"]');
  const href = (await links.count()) ? await links.first().getAttribute("href") : "/favicon.ico";
  const res = await request.get(new URL(href!, page.url()).toString());
  console.log(`input: ${href} | expected: 200 | actual: ${res.status()}`);
  expect(res.status()).toBe(200);
});
