import { test, expect } from "@playwright/test";
import { PASSWORD, createTutorViaApi, loginViaUi, uniqueEmail } from "./helpers";

test("học viên đặt lịch, gia sư xác nhận, học viên thấy trạng thái đổi", async ({ browser, request }) => {
  const tutor = await createTutorViaApi(request);

  // --- Học viên: đăng ký, mở trang gia sư, đặt lịch ---
  const studentCtx = await browser.newContext();
  const student = await studentCtx.newPage();
  const studentEmail = uniqueEmail("student");
  await student.goto("/register");
  await student.locator('input[name="fullName"]').fill("Học viên đặt lịch");
  await student.locator('input[name="email"]').fill(studentEmail);
  await student.locator('input[name="password"]').fill(PASSWORD);
  await student.getByRole("button", { name: "Đăng ký" }).click();
  await expect(student).toHaveURL(/\/dashboard/);

  await student.goto(`/tutors/${tutor.tutorProfileId}`);
  await expect(student.getByRole("heading", { name: tutor.fullName })).toBeVisible();
  await student.getByRole("button", { name: "Đặt lịch" }).first().click();
  await student.getByRole("button", { name: "Xác nhận đặt lịch" }).click();
  await expect(student.getByText("Đã gửi yêu cầu đặt lịch")).toBeVisible();

  await student.goto("/bookings");
  await expect(student.getByText("Chờ xác nhận")).toBeVisible();

  // --- Gia sư: đăng nhập bằng UI, xác nhận yêu cầu ---
  const tutorCtx = await browser.newContext();
  const tutorPage = await tutorCtx.newPage();
  await loginViaUi(tutorPage, tutor.email, PASSWORD);
  await tutorPage.goto("/bookings");
  await expect(tutorPage.getByText("Học viên đặt lịch")).toBeVisible();
  await tutorPage.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(tutorPage.getByText("Đã xác nhận")).toBeVisible();
  // Buổi học chưa diễn ra nên chưa được đánh dấu hoàn thành.
  await expect(tutorPage.getByRole("button", { name: "Đánh dấu hoàn thành" })).toHaveCount(0);

  // --- Học viên tải lại: thấy lịch đã được xác nhận và có nút thanh toán ---
  await student.reload();
  await expect(student.getByText("Đã xác nhận")).toBeVisible();
  await expect(student.getByRole("button", { name: /Thanh toán/ })).toBeVisible();

  await studentCtx.close();
  await tutorCtx.close();
});

test("gia sư không đặt lịch được trên trang gia sư", async ({ page, request }) => {
  const tutor = await createTutorViaApi(request);
  await loginViaUi(page, tutor.email, PASSWORD);
  await page.goto(`/tutors/${tutor.tutorProfileId}`);
  await expect(page.getByText("Chỉ học viên mới đặt được lịch").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Đặt lịch" })).toHaveCount(0);
});
