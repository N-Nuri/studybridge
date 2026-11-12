import { APIRequestContext, Page, expect } from "@playwright/test";

export const API = "http://localhost:4000";
export const PASSWORD = "E2e-Pass-2026!";

/** Email duy nhất mỗi lần chạy để test không đụng dữ liệu của lần trước. */
export function uniqueEmail(prefix: string) {
  return `e2e.${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@studybridge.dev`;
}

/** Dựng sẵn 1 gia sư có hồ sơ, môn dạy và giờ rảnh cả tuần qua API, để test UI tập trung vào luồng của học viên. */
export async function createTutorViaApi(request: APIRequestContext) {
  const email = uniqueEmail("tutor");
  const fullName = `Gia sư E2E ${Date.now() % 100000}`;

  const reg = await request.post(`${API}/api/auth/register`, {
    data: { email, password: PASSWORD, fullName, role: "TUTOR" },
  });
  expect(reg.ok()).toBeTruthy();
  const { accessToken } = await reg.json();
  const auth = { Authorization: `Bearer ${accessToken}` };

  const subjects = (await (await request.get(`${API}/api/subjects`)).json()).subjects as { id: string }[];
  expect(subjects.length).toBeGreaterThan(0); // cần đã chạy `npm run prisma:seed`
  const profile = await request.put(`${API}/api/tutors/me`, {
    headers: auth,
    data: { bio: "Gia sư tạo bởi bài test E2E", hourlyRate: 200000, subjectIds: [subjects[0].id] },
  });
  expect(profile.ok()).toBeTruthy();
  const tutorProfileId = (await profile.json()).profile.id as string;

  for (let day = 0; day <= 6; day++) {
    const slot = await request.post(`${API}/api/tutors/me/availability`, {
      headers: auth,
      data: { dayOfWeek: day, startTime: "08:00", endTime: "20:00" },
    });
    expect(slot.ok()).toBeTruthy();
  }
  return { email, fullName, tutorProfileId };
}

export async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}
