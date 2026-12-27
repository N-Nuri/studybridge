import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { API, PASSWORD, createTutorViaApi, uniqueEmail } from "./helpers";

async function registerViaApi(request: APIRequestContext) {
  const res = await request.post(`${API}/api/auth/register`, {
    data: { email: uniqueEmail("session"), password: PASSWORD, fullName: "Học viên phiên", role: "STUDENT" },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as { user: unknown; accessToken: string; refreshToken: string };
}

/** Nạp sẵn phiên đăng nhập vào trình duyệt giống như người dùng quay lại sau một lúc. */
async function openSignedIn(page: Page, session: { user: unknown; accessToken: string; refreshToken: string }) {
  await page.goto("/");
  await page.evaluate(({ user, accessToken, refreshToken }) => {
    localStorage.setItem("studybridge_tokens", JSON.stringify({ accessToken, refreshToken }));
    localStorage.setItem("studybridge_user", JSON.stringify(user));
  }, session);
}

test("access token hết hạn thì tự gia hạn, không bị đăng xuất", async ({ page, request }) => {
  const session = await registerViaApi(request);
  await openSignedIn(page, { ...session, accessToken: "da-het-han" });
  await page.goto("/bookings");
  await expect(page.getByText("Chưa có lịch đặt nào.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
});

test("token hết hạn giữa chừng vẫn tải được dữ liệu", async ({ page, request }) => {
  // Phải có sẵn một lịch: trang rỗng trông giống hệt trang tải lỗi
  const session = await registerViaApi(request);
  const tutor = await createTutorViaApi(request);
  const { tutor: profile } = await (await request.get(`${API}/api/tutors/${tutor.tutorProfileId}`)).json();
  const date = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
  const booked = await request.post(`${API}/api/bookings`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
    data: {
      tutorProfileId: tutor.tutorProfileId,
      subjectId: profile.tutorSubjects[0].subject.id,
      startTime: `${date}T09:00:00+07:00`,
      endTime: `${date}T10:00:00+07:00`,
    },
  });
  expect(booked.ok()).toBeTruthy();
  await openSignedIn(page, session);
  let rejected = false;
  await page.route("**/api/bookings/me", async (route) => {
    if (rejected) return route.continue();
    rejected = true;
    await route.fulfill({ status: 401, json: { message: "Invalid or expired access token" } });
  });
  await page.goto("/bookings");
  await expect(page.getByText("Chờ xác nhận")).toBeVisible();
});

test("refresh token cũng hỏng thì đưa về trang đăng nhập", async ({ page, request }) => {
  const session = await registerViaApi(request);
  await openSignedIn(page, { ...session, accessToken: "hong", refreshToken: "hong" });
  await page.goto("/bookings");
  await expect(page).toHaveURL(/\/login/);
});

test("mở một lịch không tồn tại thì báo không tìm thấy", async ({ page, request }) => {
  await openSignedIn(page, await registerViaApi(request));
  await page.goto("/bookings/khong-ton-tai");
  await expect(page.getByText("Không tìm thấy lịch học này.")).toBeVisible();
});
