import { test, expect } from "@playwright/test";
import { API, PASSWORD, loginViaUi, uniqueEmail } from "./helpers";

const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

test.describe("admin", () => {
  test.skip(!adminEmail || !adminPassword, "cần ADMIN_EMAIL / ADMIN_PASSWORD (tạo bởi npm run prisma:seed)");

  test("admin thấy trang tổng quan và danh sách người dùng", async ({ page }) => {
    await loginViaUi(page, adminEmail!, adminPassword!);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Tổng quan hệ thống" })).toBeVisible();
    await expect(page.getByText("Doanh thu", { exact: true })).toBeVisible();

    await page.goto("/admin/users");
    await expect(page.getByText(adminEmail!)).toBeVisible();
  });

  test("học viên không vào được khu vực admin", async ({ page, request }) => {
    const email = uniqueEmail("nonadmin");
    await request.post(`${API}/api/auth/register`, {
      data: { email, password: PASSWORD, fullName: "Không phải admin", role: "STUDENT" },
    });
    await loginViaUi(page, email, PASSWORD);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Tổng quan hệ thống" })).toHaveCount(0);
  });
});
