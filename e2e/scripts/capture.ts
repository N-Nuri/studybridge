/**
 * Dựng dữ liệu mẫu qua API rồi chụp ảnh màn hình + quay video demo.
 *   npx tsx e2e/scripts/capture.ts          (API :4000 và web :3000 phải đang chạy)
 * Kết quả: docs/screenshots/*.png và docs/demo/booking-flow.webm
 */
import { chromium, request as pwRequest, APIRequestContext, Page } from "@playwright/test";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { prisma } from "../../apps/api/src/lib/prisma";

const ROOT = path.join(__dirname, "..", "..");
dotenv.config({ path: path.join(ROOT, "apps", "api", ".env") });

const API = "http://localhost:4000";
const WEB = "http://localhost:3000";
const PASSWORD = "Demo-Pass-2026!";
const SHOTS = path.join(ROOT, "docs", "screenshots");
const DEMO = path.join(ROOT, "docs", "demo");
const stamp = Date.now() % 1_000_000;

type Auth = { id: string; email: string; token: string; headers: { Authorization: string } };

async function register(api: APIRequestContext, name: string, role: "STUDENT" | "TUTOR"): Promise<Auth> {
  const slug = name.replace(/[đĐ]/g, "d").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, ".").toLowerCase();
  const email = `demo.${slug}.${stamp}@studybridge.dev`;
  const res = await api.post(`${API}/api/auth/register`, { data: { email, password: PASSWORD, fullName: name, role } });
  if (!res.ok()) throw new Error(`register ${name}: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  return { id: body.user.id, email, token: body.accessToken, headers: { Authorization: `Bearer ${body.accessToken}` } };
}

/** "YYYY-MM-DDTHH:mm:00+07:00" cho ngày N ngày nữa theo giờ Việt Nam (UTC+7 cố định). */
function vnSlot(daysAhead: number, hourOnWeekday: number, minutes = 60) {
  const base = new Date(Date.now() + 7 * 3600_000 + daysAhead * 86400_000);
  // Giờ rảnh mẫu: T2–T6 18:00–21:00, T7/CN 09:00–17:00, nên cuối tuần phải đặt giờ khác
  const weekend = base.getUTCDay() === 0 || base.getUTCDay() === 6;
  const hour = weekend ? 10 : hourOnWeekday;
  const d = base.toISOString().slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  const end = hour * 60 + minutes;
  return {
    start: `${d}T${pad(hour)}:00:00+07:00`,
    end: `${d}T${pad(Math.floor(end / 60))}:${pad(end % 60)}:00+07:00`,
  };
}

/** Xoá tài khoản do chính script này / bộ E2E tạo ra (email demo.* và e2e.*) để ảnh chụp không bị lẫn dữ liệu cũ. */
async function cleanup() {
  const where = { OR: [{ email: { startsWith: "demo." } }, { email: { startsWith: "e2e." } }] };
  const users = await prisma.user.findMany({ where, select: { id: true } });
  const ids = users.map((u) => u.id);
  const profiles = await prisma.tutorProfile.findMany({ where: { userId: { in: ids } }, select: { id: true } });
  const pids = profiles.map((p) => p.id);
  const bookings = await prisma.booking.findMany({
    where: { OR: [{ studentId: { in: ids } }, { tutorProfileId: { in: pids } }] },
    select: { id: true },
  });
  const bids = bookings.map((b) => b.id);
  await prisma.$transaction([
    prisma.review.deleteMany({ where: { bookingId: { in: bids } } }),
    prisma.payment.deleteMany({ where: { bookingId: { in: bids } } }),
    prisma.message.deleteMany({ where: { bookingId: { in: bids } } }),
    prisma.booking.deleteMany({ where: { id: { in: bids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  console.log(`cleanup: removed ${ids.length} demo/e2e users, ${bids.length} bookings`);
}

async function main() {
  await cleanup();
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(DEMO, { recursive: true });
  const api = await pwRequest.newContext();
  const subjects = (await (await api.get(`${API}/api/subjects`)).json()).subjects as { id: string; name: string }[];
  const byName = (n: string) => subjects.find((s) => s.name === n)!.id;

  // ---------- Dữ liệu mẫu ----------
  const tutorSpecs = [
    { name: "Nguyễn Minh Anh", bio: "Cử nhân Sư phạm Toán, 5 năm kinh nghiệm luyện thi vào lớp 10 và THPT Quốc gia.", rate: 250000, subject: "Toán học" },
    { name: "Trần Quốc Bảo", bio: "Kỹ sư phần mềm, dạy lập trình Python và tư duy thuật toán cho người mới bắt đầu.", rate: 300000, subject: "Tin học" },
    { name: "Lê Thu Hà", bio: "IELTS 8.0, chuyên luyện nói và viết. Lộ trình cá nhân hoá theo mục tiêu điểm.", rate: 350000, subject: "Tiếng Anh" },
    { name: "Phạm Đức Long", bio: "Thạc sĩ Vật lý, giúp học sinh hiểu bản chất thay vì học thuộc công thức.", rate: 200000, subject: "Vật lý" },
  ];
  const tutors: (Auth & { profileId: string; subjectId: string; name: string })[] = [];
  for (const t of tutorSpecs) {
    const a = await register(api, t.name, "TUTOR");
    const subjectId = byName(t.subject);
    const prof = await api.put(`${API}/api/tutors/me`, {
      headers: a.headers,
      data: { bio: t.bio, hourlyRate: t.rate, subjectIds: [subjectId] },
    });
    const profileId = (await prof.json()).profile.id as string;
    for (const day of [1, 2, 3, 4, 5, 6, 0]) {
      await api.post(`${API}/api/tutors/me/availability`, {
        headers: a.headers,
        data: { dayOfWeek: day, startTime: day === 0 || day === 6 ? "09:00" : "18:00", endTime: day === 0 || day === 6 ? "17:00" : "21:00" },
      });
    }
    tutors.push({ ...a, profileId, subjectId, name: t.name });
  }

  const student = await register(api, "Hoàng Gia Huy", "STUDENT");
  const reviewers = [student, await register(api, "Võ Khánh Linh", "STUDENT"), await register(api, "Đặng Tuấn Kiệt", "STUDENT")];

  // Mỗi gia sư đầu có vài buổi đã hoàn thành + đánh giá để trang tìm kiếm có sao
  const comments = [
    [5, "Cô giảng rất dễ hiểu, con tiến bộ rõ chỉ sau 3 buổi."],
    [5, "Lịch dạy đúng giờ, bài tập sát đề thi."],
    [4, "Nhiệt tình, nhưng mình mong có thêm bài tập về nhà."],
  ] as const;
  for (let ti = 0; ti < 3; ti++) {
    for (let ri = 0; ri < reviewers.length; ri++) {
      const r = reviewers[ri];
      const slot = vnSlot(1 + ri + ti * 3, 19 + (ti % 2));
      const b = await api.post(`${API}/api/bookings`, {
        headers: r.headers,
        data: { tutorProfileId: tutors[ti].profileId, subjectId: tutors[ti].subjectId, startTime: slot.start, endTime: slot.end },
      });
      if (!b.ok()) throw new Error(`booking: ${b.status()} ${await b.text()}`);
      const id = (await b.json()).booking.id as string;
      await api.patch(`${API}/api/bookings/${id}/confirm`, { headers: tutors[ti].headers });
      await api.patch(`${API}/api/bookings/${id}/complete`, { headers: tutors[ti].headers });
      const [rating, comment] = comments[(ri + ti) % comments.length];
      const rv = await api.post(`${API}/api/bookings/${id}/review`, { headers: r.headers, data: { rating, comment } });
      if (!rv.ok()) throw new Error(`review: ${rv.status()} ${await rv.text()}`);
    }
  }

  // Học viên chính có 1 lịch đã xác nhận (có chat) và 1 lịch chờ xác nhận
  const mk = async (tutorIdx: number, daysAhead: number, hour: number) => {
    const slot = vnSlot(daysAhead, hour);
    const b = await api.post(`${API}/api/bookings`, {
      headers: student.headers,
      data: { tutorProfileId: tutors[tutorIdx].profileId, subjectId: tutors[tutorIdx].subjectId, startTime: slot.start, endTime: slot.end },
    });
    if (!b.ok()) throw new Error(`booking: ${b.status()} ${await b.text()}`);
    return (await b.json()).booking.id as string;
  };
  const confirmedId = await mk(0, 10, 19);
  await api.patch(`${API}/api/bookings/${confirmedId}/confirm`, { headers: tutors[0].headers });
  await api.post(`${API}/api/bookings/${confirmedId}/messages`, { headers: student.headers, data: { content: "Chào cô, em muốn ôn lại phần hàm số bậc hai ạ." } });
  await api.post(`${API}/api/bookings/${confirmedId}/messages`, { headers: tutors[0].headers, data: { content: "Chào em! Em gửi trước cho cô 2–3 bài em hay sai nhé, buổi học mình đi thẳng vào đó." } });
  await mk(3, 12, 19);

  // ---------- Chụp ảnh ----------
  const browser = await chromium.launch({ channel: process.env.E2E_BROWSER ?? "msedge" });
  const login = async (page: Page, email: string, password: string) => {
    await page.goto(`${WEB}/login`);
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await page.waitForURL(/\/dashboard/);
  };
  const shot = async (page: Page, file: string, full = false) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOTS, file), fullPage: full });
    console.log("saved", file);
  };

  const guestCtx = await browser.newContext({ viewport: { width: 1200, height: 760 } });
  const guest = await guestCtx.newPage();
  await guest.goto(WEB);
  await shot(guest, "01-trang-chu.png");
  await guest.goto(`${WEB}/tutors`);
  await guest.getByText("Nguyễn Minh Anh").first().waitFor();
  await shot(guest, "02-tim-gia-su.png", true);
  await guest.goto(`${WEB}/tutors/${tutors[0].profileId}`);
  await guest.getByText("Đánh giá từ học viên").waitFor();
  await shot(guest, "03-chi-tiet-gia-su.png", true);
  await guestCtx.close();

  const sCtx = await browser.newContext({ viewport: { width: 1200, height: 760 } });
  const sPage = await sCtx.newPage();
  await login(sPage, student.email, PASSWORD);
  await sPage.goto(`${WEB}/bookings`);
  await sPage.getByText("Chờ xác nhận").first().waitFor();
  await shot(sPage, "04-lich-cua-toi-hoc-vien.png", true);
  await sPage.goto(`${WEB}/bookings/${confirmedId}`);
  await sPage.getByText("Em gửi trước cho cô").waitFor();
  await shot(sPage, "05-chat-theo-lich-hoc.png", true);
  await sCtx.close();

  const tCtx = await browser.newContext({ viewport: { width: 1200, height: 760 } });
  const tPage = await tCtx.newPage();
  await login(tPage, tutors[0].email, PASSWORD);
  await tPage.goto(`${WEB}/dashboard/availability`);
  await shot(tPage, "06-gio-ranh-gia-su.png", true);
  await tCtx.close();

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const aCtx = await browser.newContext({ viewport: { width: 1200, height: 1020 } });
    const aPage = await aCtx.newPage();
    await login(aPage, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    await aPage.goto(`${WEB}/admin`);
    await aPage.getByRole("heading", { name: "Tổng quan hệ thống" }).waitFor();
    await aPage.waitForTimeout(3000); // chờ hoạt ảnh vẽ biểu đồ kết thúc (không dùng fullPage: đổi cỡ cửa sổ làm Recharts vẽ lại từ đầu)
    await shot(aPage, "07-admin-tong-quan.png");
    await aPage.goto(`${WEB}/admin/users`);
    await aPage.getByText(student.email).first().waitFor().catch(() => undefined);
    await shot(aPage, "08-admin-nguoi-dung.png");
    await aCtx.close();
  }

  // Quay video cần ffmpeg của Playwright (`npx playwright install ffmpeg`), nên chỉ chạy khi đặt CAPTURE_VIDEO=1
  if (process.env.CAPTURE_VIDEO === "1") {
    // ---------- Quay video: học viên mới đặt lịch, gia sư xác nhận ----------
    const newStudent = await register(api, "Bùi Thanh Tâm", "STUDENT");
    const vCtx = await browser.newContext({
      viewport: { width: 1200, height: 720 },
      recordVideo: { dir: DEMO, size: { width: 1200, height: 720 } },
    });
    const v = await vCtx.newPage();
    const pause = (ms = 1200) => v.waitForTimeout(ms);
    await login(v, newStudent.email, PASSWORD);
    await pause();
    await v.goto(`${WEB}/tutors`);
    await v.getByText("Nguyễn Minh Anh").first().waitFor();
    await pause(1800);
    await v.getByText("Nguyễn Minh Anh").first().click();
    await v.getByText("Đánh giá từ học viên").waitFor();
    await pause(1800);
    await v.getByRole("button", { name: "Đặt lịch" }).first().click();
    await pause(1500);
    await v.getByRole("button", { name: "Xác nhận đặt lịch" }).click();
    await v.getByText("Đã gửi yêu cầu đặt lịch").waitFor();
    await pause(1500);
    await v.goto(`${WEB}/bookings`);
    await v.getByText("Chờ xác nhận").first().waitFor();
    await pause(1800);
    // Gia sư xác nhận từ phía khác (qua API) — trang của học viên nhận thông báo real-time
    const list = (await (await api.get(`${API}/api/bookings/me`, { headers: newStudent.headers })).json()).bookings as { id: string }[];
    await api.patch(`${API}/api/bookings/${list[0].id}/confirm`, { headers: tutors[0].headers });
    await v.getByText("Đã xác nhận").first().waitFor({ timeout: 8000 }).catch(async () => {
      await v.reload();
      await v.getByText("Đã xác nhận").first().waitFor();
    });
    await pause(2500);
    const videoPath = await v.video()!.path();
    await vCtx.close();
    const finalVideo = path.join(DEMO, "booking-flow.webm");
    fs.renameSync(videoPath, finalVideo);
    console.log("saved", path.relative(ROOT, finalVideo), `${(fs.statSync(finalVideo).size / 1024).toFixed(0)} KB`);

  }

  await browser.close();
  await api.dispose();
  await prisma.$disconnect();
  console.log("demo accounts password: see script (demo.*@studybridge.dev)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
