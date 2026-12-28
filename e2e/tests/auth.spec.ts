import { test, expect } from "@playwright/test";
import { API, PASSWORD, loginViaUi, uniqueEmail } from "./helpers";

test("đăng ký học viên mới rồi vào thẳng dashboard", async ({ page }) => {
  const email = uniqueEmail("student");
  await page.goto("/register");
  await page.locator('input[name="fullName"]').fill("Học viên E2E");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Đăng ký" }).click();

  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: "Xin chào, Học viên E2E" })).toBeVisible();
});

test("đăng nhập sai mật khẩu hiện lỗi và ở lại trang đăng nhập", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill("khong.ton.tai@studybridge.dev");
  await page.locator('input[name="password"]').fill("sai-mat-khau");
  await page.getByRole("button", { name: "Đăng nhập" }).click();

  await expect(page.getByText("Email hoặc mật khẩu không đúng")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("trang cần đăng nhập đẩy người chưa đăng nhập về /login", async ({ page }) => {
  await page.goto("/bookings");
  await expect(page).toHaveURL(/\/login/);
});

test("đăng ký rồi đăng nhập lại bằng chính tài khoản đó", async ({ page, request }) => {
  const email = uniqueEmail("relogin");
  const res = await request.post(`${API}/api/auth/register`, {
    data: { email, password: PASSWORD, fullName: "Người quay lại", role: "STUDENT" },
  });
  expect(res.status()).toBe(201);
  await loginViaUi(page, email, PASSWORD);
  await expect(page.getByRole("heading", { name: "Xin chào, Người quay lại" })).toBeVisible();
});

test("form đăng ký báo lỗi ngay trên trình duyệt khi dữ liệu chưa hợp lệ", async ({ page }) => {
  await page.goto("/register");
  await page.locator('input[name="password"]').fill("123");
  await page.getByRole("button", { name: "Đăng ký" }).click();

  await expect(page.getByText("Vui lòng nhập họ tên")).toBeVisible();
  await expect(page.getByText("Mật khẩu tối thiểu 8 ký tự")).toBeVisible();
  await expect(page).toHaveURL(/\/register/);
});

test("trang tổng quan hiện vai trò bằng tiếng Việt, không lộ thông tin kỹ thuật", async ({ page, request }) => {
  const email = uniqueEmail("overview");
  const res = await request.post(`${API}/api/auth/register`, {
    data: { email, password: PASSWORD, fullName: "Người xem tổng quan", role: "STUDENT" },
  });
  expect(res.status()).toBe(201);
  await loginViaUi(page, email, PASSWORD);

  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Xin chào, Người xem tổng quan" })).toBeVisible();
  const shown = await main.innerText();
  console.log(`input: tài khoản STUDENT | expected: "Học viên", không có User ID / API | actual: ${shown.replace(/\n+/g, " / ")}`);

  await expect(main.getByText("Học viên", { exact: true })).toBeVisible();
  await expect(main).not.toContainText("STUDENT");
  await expect(main).not.toContainText("User ID");
  await expect(main).not.toContainText("/api/");
});

test("thanh menu hiện vai trò bằng tiếng Việt", async ({ page, request }) => {
  const email = uniqueEmail("nav");
  const res = await request.post(`${API}/api/auth/register`, {
    data: { email, password: PASSWORD, fullName: "Người xem menu", role: "STUDENT" },
  });
  expect(res.status()).toBe(201);
  await loginViaUi(page, email, PASSWORD);

  const nav = page.locator("header nav");
  await expect(nav).toContainText("Người xem menu");
  console.log(`input: tài khoản STUDENT | expected: "Người xem menu · Học viên" | actual: ${(await nav.innerText()).replace(/\n+/g, " / ")}`);
  await expect(nav).toContainText("Người xem menu · Học viên");
  await expect(nav).not.toContainText("STUDENT");
});

test("đường dẫn không tồn tại hiện trang báo lỗi tiếng Việt", async ({ page }) => {
  const res = await page.goto("/khong-co-trang-nay");
  const shown = await page.locator("main").innerText();
  console.log(`input: /khong-co-trang-nay | expected: 404, "Không tìm thấy trang" | actual: ${res?.status()}, ${shown.replace(/\n+/g, " / ")}`);
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Không tìm thấy trang" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Về trang chủ" })).toBeVisible();
});
