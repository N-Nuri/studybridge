import "dotenv/config";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signAccessToken } from "../src/lib/jwt";
import * as authService from "../src/modules/auth/auth.service";
import * as adminService from "../src/modules/admin/admin.service";
import { formatVnTimestamp } from "../src/lib/timezone";

const SECRET = "TESTSECRETTESTSECRETTESTSECRET12";
const emails = {
  admin: "test.adm.admin@studybridge.dev",
  admin2: "test.adm.admin2@studybridge.dev",
  tutor: "test.adm.tutor@studybridge.dev",
  student: "test.adm.student@studybridge.dev",
};
let adminId: string, admin2Id: string, tutorId: string, studentId: string, profileId: string, subjectId: string;
const bookingIds: string[] = [];
let slot = 0;
const app = createApp();

const tokenFor = (id: string, role: "STUDENT" | "TUTOR" | "ADMIN") => signAccessToken({ userId: id, role });

async function booking(status: "PENDING" | "CONFIRMED" | "COMPLETED", paid = false) {
  const start = new Date(Date.UTC(2034, 0, 1 + slot++, 11, 0, 0));
  const b = await prisma.booking.create({
    data: {
      studentId, tutorProfileId: profileId, subjectId, status,
      startTime: start, endTime: new Date(start.getTime() + 3_600_000),
      ...(paid && {
        payment: { create: { amount: 100000, status: "PAID", providerRef: `adm-${slot}`, providerTxnNo: "999", providerCreatedAt: "20340101180000", paidAt: new Date() } },
      }),
    },
  });
  bookingIds.push(b.id);
  return b;
}

function mockRefundOk() {
  const fields: Record<string, string> = {
    vnp_ResponseId: "r1", vnp_Command: "refund", vnp_ResponseCode: "00", vnp_Message: "ok", vnp_TmnCode: "TESTCODE",
    vnp_Amount: "10000000", vnp_TransactionType: "02", vnp_TransactionStatus: "00",
  };
  const order = ["vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode", "vnp_TxnRef", "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo", "vnp_TransactionType", "vnp_TransactionStatus", "vnp_OrderInfo"];
  const hash = crypto.createHmac("sha512", SECRET).update(order.map((k) => fields[k] ?? "").join("|")).digest("hex");
  return jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, status: 200, json: async () => ({ ...fields, vnp_SecureHash: hash }) } as Response);
}

describe("admin", () => {
  beforeAll(async () => {
    process.env.VNPAY_TMN_CODE = "TESTCODE";
    process.env.VNPAY_HASH_SECRET = SECRET;
    process.env.VNPAY_PAY_URL = "https://sandbox.example/pay";
    process.env.VNPAY_API_URL = "https://sandbox.example/api";

    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    const passwordHash = await bcrypt.hash("password123", 10);
    const mk = async (email: string, fullName: string, role: "ADMIN" | "TUTOR" | "STUDENT") =>
      (await prisma.user.create({ data: { email, passwordHash, fullName, role } })).id;
    adminId = await mk(emails.admin, "Adm Admin", "ADMIN");
    admin2Id = await mk(emails.admin2, "Adm Admin Two", "ADMIN");
    tutorId = await mk(emails.tutor, "Adm Tutor", "TUTOR");
    studentId = await mk(emails.student, "Adm Student", "STUDENT");
    subjectId = (await prisma.subject.upsert({ where: { name: "Toán học" }, update: {}, create: { name: "Toán học" } })).id;
    profileId = (await prisma.tutorProfile.create({ data: { userId: tutorId, hourlyRate: 100000 } })).id;
    await prisma.tutorSubject.create({ data: { tutorProfileId: profileId, subjectId } });
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.tutorSubject.deleteMany({ where: { tutorProfileId: profileId } });
    await prisma.tutorProfile.deleteMany({ where: { id: profileId } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await prisma.$disconnect();
  });

  describe("access control over HTTP", () => {
    it("answers 401 without a token and 403 to a student", async () => {
      await request(app).get("/api/admin/stats").expect(401);
      await request(app).get("/api/admin/stats").set("Authorization", `Bearer ${tokenFor(studentId, "STUDENT")}`).expect(403);
      await request(app).get("/api/admin/users").set("Authorization", `Bearer ${tokenFor(tutorId, "TUTOR")}`).expect(403);
    });

    it("lets an admin read the stats", async () => {
      const res = await request(app).get("/api/admin/stats").set("Authorization", `Bearer ${tokenFor(adminId, "ADMIN")}`).expect(200);
      expect(res.body.series).toHaveLength(14);
      expect(res.body.users.total).toBeGreaterThanOrEqual(4);
    });

    it("rejects a malformed body with 400", async () => {
      await request(app)
        .patch(`/api/admin/users/${studentId}/active`)
        .set("Authorization", `Bearer ${tokenFor(adminId, "ADMIN")}`)
        .send({ isActive: "no" })
        .expect(400);
    });
  });

  describe("stats", () => {
    it("counts today's booking and payment in today's Vietnam-time bucket", async () => {
      const before = await adminService.getStats();
      await booking("COMPLETED", true);
      const after = await adminService.getStats();

      const today = formatVnTimestamp(new Date()).slice(0, 8);
      const last = after.series[after.series.length - 1];
      expect(last.day.replace(/-/g, "")).toBe(today);
      expect(last.bookings).toBeGreaterThanOrEqual(1);
      expect(after.revenue.paidAmount - before.revenue.paidAmount).toBe(100000);
      expect(after.bookings.total - before.bookings.total).toBe(1);
    });
  });

  describe("listUsers", () => {
    it("searches by name/email case-insensitively and filters by role", async () => {
      const byName = await adminService.listUsers({ q: "adm tutor", page: 1, pageSize: 20 });
      expect(byName.users.map((u) => u.email)).toEqual([emails.tutor]);

      const admins = await adminService.listUsers({ q: "test.adm.", role: "ADMIN", page: 1, pageSize: 20 });
      expect(admins.users.map((u) => u.email).sort()).toEqual([emails.admin, emails.admin2].sort());
    });

    it("paginates", async () => {
      const page = await adminService.listUsers({ q: "test.adm.", page: 2, pageSize: 3 });
      expect(page.total).toBe(4);
      expect(page.users).toHaveLength(1);
    });
  });

  describe("setUserActive", () => {
    it("refuses to lock yourself, another admin, or a missing user", async () => {
      await expect(adminService.setUserActive(adminId, adminId, false)).rejects.toMatchObject({ statusCode: 400 });
      await expect(adminService.setUserActive(adminId, admin2Id, false)).rejects.toMatchObject({ statusCode: 400 });
      await expect(adminService.setUserActive(adminId, "00000000-0000-0000-0000-000000000000", false)).rejects.toMatchObject({ statusCode: 404 });
    });

    it("locking a tutor cancels open bookings, refunds the paid one, and keeps finished ones", async () => {
      const pending = await booking("PENDING");
      const paid = await booking("CONFIRMED", true);
      const done = await booking("COMPLETED");
      const fetchSpy = mockRefundOk();

      const result = await adminService.setUserActive(adminId, tutorId, false);

      expect(result.user.isActive).toBe(false);
      expect(result.cancelledBookings).toBe(2);
      expect(result.failedBookings).toEqual([]);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const status = async (id: string) => (await prisma.booking.findUniqueOrThrow({ where: { id }, include: { payment: true } }));
      expect((await status(pending.id)).status).toBe("CANCELLED");
      expect((await status(paid.id)).status).toBe("CANCELLED");
      expect((await status(paid.id)).payment?.status).toBe("REFUNDED");
      expect((await status(done.id)).status).toBe("COMPLETED");
    });

    it("a locked account cannot log in, and its still-valid token stops working at once", async () => {
      await expect(authService.login({ email: emails.tutor, password: "password123" })).rejects.toMatchObject({ statusCode: 403 });
      await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenFor(tutorId, "TUTOR")}`).expect(403);
    });

    it("nobody can book a locked tutor", async () => {
      const { createBooking } = await import("../src/modules/bookings/booking.service");
      await expect(
        createBooking(studentId, {
          tutorProfileId: profileId, subjectId,
          startTime: "2035-06-11T18:00:00+07:00", endTime: "2035-06-11T19:00:00+07:00",
        })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("unlocking restores login", async () => {
      await adminService.setUserActive(adminId, tutorId, true);
      const login = await authService.login({ email: emails.tutor, password: "password123" });
      expect(login.user.email).toBe(emails.tutor);
    });
  });
});
