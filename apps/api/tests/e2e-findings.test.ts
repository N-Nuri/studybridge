// Các lỗi tìm được khi test đầu cuối toàn bộ chức năng. Mỗi test in ra input, kết quả mong đợi và kết quả thật.
import "dotenv/config";
import crypto from "crypto";
import { createServer, Server as HttpServer } from "http";
import { AddressInfo } from "net";
import bcrypt from "bcryptjs";
import request from "supertest";
import { io as connectSocket, Socket } from "socket.io-client";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signAccessToken } from "../src/lib/jwt";
import { signQuery } from "../src/lib/vnpay";
import { formatVnTimestamp } from "../src/lib/timezone";
import { createSocketServer } from "../src/realtime/socketServer";
import * as adminService from "../src/modules/admin/admin.service";
import * as bookingService from "../src/modules/bookings/booking.service";
import * as paymentService from "../src/modules/payments/payment.service";

const SECRET = "TESTSECRETTESTSECRETTESTSECRET12";
const emails = {
  admin: "test.find.admin@studybridge.dev",
  tutor: "test.find.tutor@studybridge.dev",
  student: "test.find.student@studybridge.dev",
  other: "test.find.other@studybridge.dev",
  mixed: "test.find.mixed@studybridge.dev",
  blank: "test.find.blank@studybridge.dev",
  tutor2: "test.find.tutor2@studybridge.dev",
};
const PASSWORD = "Password-123";
let adminId: string, tutorId: string, studentId: string, otherId: string, profileId: string, subjectId: string;
let week = 0;
const app = createApp();

function show(name: string, input: unknown, expected: unknown, actual: unknown) {
  process.stdout.write(`\n[${name}]\n  input   : ${JSON.stringify(input)}\n  expected: ${JSON.stringify(expected)}\n  actual  : ${JSON.stringify(actual)}\n`);
}

const tokenFor = (id: string, role: "STUDENT" | "TUTOR" | "ADMIN") => signAccessToken({ userId: id, role });
const outcome = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);

/** Mỗi lần gọi lùi sang một tuần khác trong năm 2036 để các lịch không đè nhau. */
function futureSlot() {
  const start = new Date(Date.UTC(2036, 0, 7 + 7 * week++, 2, 0, 0)); // 09:00 giờ VN
  return { startTime: start.toISOString(), endTime: new Date(start.getTime() + 3_600_000).toISOString() };
}

async function book() {
  return bookingService.createBooking(studentId, { tutorProfileId: profileId, subjectId, ...futureSlot() });
}
async function confirmedBooking() {
  const booking = await book();
  await bookingService.confirmBooking(tutorId, booking.id);
  return booking;
}
const moveToPast = (id: string) =>
  prisma.booking.update({
    where: { id },
    data: { startTime: new Date(Date.now() - 3 * 3_600_000), endTime: new Date(Date.now() - 2 * 3_600_000) },
  });

async function payLink(bookingId: string) {
  const { paymentUrl } = await paymentService.createPaymentLink(studentId, bookingId, "127.0.0.1");
  return new URL(paymentUrl).searchParams;
}
const vnpayReturn = (link: URLSearchParams) =>
  Object.fromEntries(
    new URLSearchParams(
      signQuery(
        {
          vnp_Amount: link.get("vnp_Amount")!,
          vnp_ResponseCode: "00",
          vnp_TransactionNo: "14012345",
          vnp_TransactionStatus: "00",
          vnp_TxnRef: link.get("vnp_TxnRef")!,
        },
        SECRET
      )
    )
  );

/** Giả API hoàn tiền của VNPay, trả lời chậm như ngân hàng thật. */
function mockRefundApi() {
  const fields: Record<string, string> = {
    vnp_ResponseId: "r1", vnp_Command: "refund", vnp_ResponseCode: "00", vnp_Message: "ok",
    vnp_TmnCode: "TESTCODE", vnp_TransactionType: "02", vnp_TransactionStatus: "00",
  };
  const order = [
    "vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode", "vnp_TxnRef",
    "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo", "vnp_TransactionType",
    "vnp_TransactionStatus", "vnp_OrderInfo",
  ];
  const hash = crypto.createHmac("sha512", SECRET).update(order.map((k) => fields[k] ?? "").join("|")).digest("hex");
  return jest.spyOn(global, "fetch").mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { ok: true, status: 200, json: async () => ({ ...fields, vnp_SecureHash: hash }) } as Response;
  });
}

const paymentOf = (bookingId: string) => prisma.payment.findUnique({ where: { bookingId } });

async function cleanUp() {
  const users = await prisma.user.findMany({ where: { email: { in: Object.values(emails), mode: "insensitive" } } });
  const ids = users.map((u) => u.id);
  await prisma.booking.deleteMany({
    where: { OR: [{ studentId: { in: ids } }, { tutorProfile: { userId: { in: ids } } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  Object.assign(process.env, {
    VNPAY_TMN_CODE: "TESTCODE",
    VNPAY_HASH_SECRET: SECRET,
    VNPAY_PAY_URL: "https://sandbox.example/pay",
    VNPAY_API_URL: "https://sandbox.example/api",
  });
  await cleanUp();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const create = async (email: string, role: "STUDENT" | "TUTOR" | "ADMIN") =>
    (await prisma.user.create({ data: { email, passwordHash, fullName: email.split("@")[0], role } })).id;
  adminId = await create(emails.admin, "ADMIN");
  tutorId = await create(emails.tutor, "TUTOR");
  studentId = await create(emails.student, "STUDENT");
  otherId = await create(emails.other, "STUDENT");
  subjectId = (await prisma.subject.upsert({ where: { name: "Toán học" }, update: {}, create: { name: "Toán học" } })).id;
  profileId = (await prisma.tutorProfile.create({ data: { userId: tutorId, hourlyRate: 200000 } })).id;
  await prisma.tutorSubject.create({ data: { tutorProfileId: profileId, subjectId } });
  await prisma.availability.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ tutorProfileId: profileId, dayOfWeek, startTime: "00:00", endTime: "23:59" })),
  });
});

afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

describe("đặt lịch", () => {
  it("5 yêu cầu cùng lúc cho một khung giờ chỉ tạo đúng 1 lịch", async () => {
    const slot = futureSlot();
    // Mở sẵn nhiều kết nối database như server đang chạy, để 5 yêu cầu thật sự chạy song song
    await Promise.all(Array.from({ length: 5 }, () => prisma.$queryRaw`SELECT pg_sleep(0.05)::text`));
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        outcome(bookingService.createBooking(studentId, { tutorProfileId: profileId, subjectId, ...slot }))
      )
    );
    const created = results.filter((r) => r === "ok").length;
    show("đặt trùng cùng lúc", { requests: 5, ...slot }, 1, created);
    expect(created).toBe(1);
  });

  it("gia sư đổi giá không làm đổi giá lịch đã đặt", async () => {
    const booking = await confirmedBooking();
    await prisma.tutorProfile.update({ where: { id: profileId }, data: { hourlyRate: 500000 } });
    try {
      const { amount } = await paymentService.createPaymentLink(studentId, booking.id, "127.0.0.1");
      const listed = (await bookingService.listMyBookings(studentId, "STUDENT")).find((b) => b.id === booking.id)!;
      show("giá lúc đặt", { rateWhenBooked: 200000, rateNow: 500000 }, [200000, 200000], [amount, Number(listed.hourlyRate)]);
      expect(amount).toBe(200000);
      expect(Number(listed.hourlyRate)).toBe(200000);
    } finally {
      await prisma.tutorProfile.update({ where: { id: profileId }, data: { hourlyRate: 200000 } });
    }
  });

  it("học viên không tự huỷ được buổi đã xác nhận và đã bắt đầu", async () => {
    const booking = await confirmedBooking();
    await moveToPast(booking.id);
    const result = await outcome(bookingService.cancelBooking(studentId, booking.id));
    const status = (await prisma.booking.findUnique({ where: { id: booking.id } }))!.status;
    show("huỷ buổi đã học", { by: "học viên", started: true }, "CONFIRMED", status);
    expect(status).toBe("CONFIRMED");
    expect(result).toMatch(/đã bắt đầu/);
  });

  it("gia sư vẫn huỷ được buổi đã bắt đầu (ví dụ buổi học không diễn ra)", async () => {
    const booking = await confirmedBooking();
    await moveToPast(booking.id);
    const cancelled = await bookingService.cancelBooking(tutorId, booking.id);
    show("gia sư huỷ", { by: "gia sư", started: true }, "CANCELLED", cancelled.status);
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("admin khoá học viên vẫn huỷ được mọi lịch đang mở, kể cả buổi đã bắt đầu", async () => {
    const booking = await confirmedBooking();
    await moveToPast(booking.id);
    await adminService.setUserActive(adminId, studentId, false);
    await adminService.setUserActive(adminId, studentId, true);
    const status = (await prisma.booking.findUnique({ where: { id: booking.id } }))!.status;
    show("admin khoá", { locked: emails.student }, "CANCELLED", status);
    expect(status).toBe("CANCELLED");
  });
});

describe("thanh toán", () => {
  it("vẫn trả tiền được sau khi gia sư đánh dấu hoàn thành", async () => {
    const booking = await confirmedBooking();
    await moveToPast(booking.id);
    await bookingService.completeBooking(tutorId, booking.id);
    const result = await outcome(paymentService.createPaymentLink(studentId, booking.id, "127.0.0.1"));
    show("trả sau buổi học", { status: "COMPLETED" }, "ok", result);
    expect(result).toBe("ok");
  });

  it("tiền trả vào lịch đã huỷ được hoàn lại ngay", async () => {
    const booking = await confirmedBooking();
    const link = await payLink(booking.id);
    await bookingService.cancelBooking(studentId, booking.id);
    const refund = mockRefundApi();
    await paymentService.applyVnpayResult(vnpayReturn(link));
    const status = (await paymentOf(booking.id))!.status;
    show("trả vào lịch đã huỷ", { booking: "CANCELLED", vnpay: "00" }, "REFUNDED", status);
    expect(status).toBe("REFUNDED");
    expect(refund).toHaveBeenCalledTimes(1);
  });

  it("bấm thanh toán 2 lần rồi trả bằng link đầu vẫn được ghi nhận đúng giao dịch đó", async () => {
    const booking = await confirmedBooking();
    const first = await payLink(booking.id);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const second = await payLink(booking.id);
    await paymentService.applyVnpayResult(vnpayReturn(first));
    const payment = (await paymentOf(booking.id))!;
    const expected = { status: "PAID", ref: first.get("vnp_TxnRef"), created: first.get("vnp_CreateDate") };
    const actual = { status: payment.status, ref: payment.providerRef, created: payment.providerCreatedAt };
    show("trả bằng link cũ", { links: [first.get("vnp_TxnRef"), second.get("vnp_TxnRef")] }, expected, actual);
    expect(actual).toEqual(expected);
  });

  it("bấm huỷ 3 lần liên tiếp chỉ gửi 1 yêu cầu hoàn tiền", async () => {
    const booking = await confirmedBooking();
    await paymentService.applyVnpayResult(vnpayReturn(await payLink(booking.id)));
    const refund = mockRefundApi();
    await Promise.all([1, 2, 3].map(() => outcome(bookingService.cancelBooking(studentId, booking.id))));
    show("huỷ liên tiếp", { clicks: 3 }, 1, refund.mock.calls.length);
    expect(refund).toHaveBeenCalledTimes(1);
  });
});

describe("dữ liệu nhập", () => {
  it("email không phân biệt hoa thường", async () => {
    const register = (email: string) =>
      request(app).post("/api/auth/register").send({ email, password: PASSWORD, fullName: "Mixed", role: "STUDENT" });
    await register("Test.Find.Mixed@studybridge.dev").expect(201);
    const again = await register(emails.mixed);
    const login = await request(app).post("/api/auth/login").send({ email: "TEST.FIND.MIXED@studybridge.dev", password: PASSWORD });
    show("email hoa thường", { registered: "Test.Find.Mixed@…", again: emails.mixed }, [409, 200], [again.status, login.status]);
    expect(again.status).toBe(409);
    expect(login.status).toBe(200);
  });

  it("từ chối họ tên và tin nhắn chỉ có dấu cách", async () => {
    const name = await request(app)
      .post("/api/auth/register")
      .send({ email: emails.blank, password: PASSWORD, fullName: "   ", role: "STUDENT" });
    const booking = await book();
    const message = await request(app)
      .post(`/api/bookings/${booking.id}/messages`)
      .set("Authorization", `Bearer ${tokenFor(studentId, "STUDENT")}`)
      .send({ content: "   " });
    show("chuỗi trắng", { fullName: "   ", content: "   " }, [400, 400], [name.status, message.status]);
    expect([name.status, message.status]).toEqual([400, 400]);
  });

  it.each([1e12, 0.001, 999])("từ chối giá gia sư %p", async (hourlyRate) => {
    const res = await request(app)
      .put("/api/tutors/me")
      .set("Authorization", `Bearer ${tokenFor(tutorId, "TUTOR")}`)
      .send({ hourlyRate, subjectIds: [subjectId] });
    show("giá không hợp lệ", { hourlyRate }, 400, res.status);
    expect(res.status).toBe(400);
  });

  it("thông báo đăng nhập sai bằng tiếng Việt", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: emails.student, password: "sai-mat-khau" });
    show("sai mật khẩu", { email: emails.student }, "Email hoặc mật khẩu không đúng", res.body.message);
    expect(res.body.message).toBe("Email hoặc mật khẩu không đúng");
  });
});

describe("socket", () => {
  let server: HttpServer;
  let io: ReturnType<typeof createSocketServer>;
  let url: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = createServer(app);
    io = createSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    url = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    sockets.forEach((s) => s.close());
    await new Promise<void>((resolve) => io.close(() => resolve()));
  });

  const connect = (userId: string, role: "STUDENT" | "TUTOR") =>
    new Promise<Socket>((resolve, reject) => {
      const socket = connectSocket(url, { auth: { token: tokenFor(userId, role) }, transports: ["websocket"] });
      sockets.push(socket);
      socket.on("connect", () => resolve(socket));
      socket.on("connect_error", reject);
    });
  const join = (socket: Socket, bookingId: unknown) =>
    new Promise<{ ok: boolean }>((resolve) => socket.emit("chat:join", { bookingId }, resolve));
  const wait = () => new Promise((resolve) => setTimeout(resolve, 300));

  it("gói tin hỏng không làm sập server", async () => {
    const client = await connect(studentId, "STUDENT");
    const serverSide = io.sockets.sockets.get(client.id!)!;
    // Gọi thẳng hàm xử lý phía server: một lỗi ném ra ở đây sẽ làm tiến trình thật dừng hẳn
    const bad: [string, unknown[]][] = [
      ["chat:join", []],
      ["chat:join", [null]],
      ["chat:join", [{ bookingId: { not: "a string" } }, "không phải hàm"]],
      ["chat:leave", []],
      ["chat:typing", [null]],
    ];
    const crashes: string[] = [];
    for (const [event, args] of bad) {
      for (const handler of serverSide.listeners(event)) {
        try {
          await handler(...args);
        } catch (err) {
          crashes.push(`${event}: ${(err as Error).constructor.name}`);
        }
      }
    }
    show("gói tin hỏng", bad, [], crashes);
    expect(crashes).toEqual([]);
    const booking = await book();
    expect((await join(client, booking.id)).ok).toBe(true);
  });

  it("người ngoài không chèn được trạng thái đang nhập vào phòng chat", async () => {
    const booking = await book();
    const tutor = await connect(tutorId, "TUTOR");
    await join(tutor, booking.id);
    const stranger = await connect(otherId, "STUDENT");
    const received: unknown[] = [];
    tutor.on("chat:typing", (p) => received.push(p));
    stranger.emit("chat:typing", { bookingId: booking.id, isTyping: true });
    await wait();
    show("người ngoài gõ", { stranger: emails.other }, [], received);
    expect(received).toEqual([]);
  });
});

describe("lỗi tìm được khi thử tay (29/12)", () => {
  let tutor2Id: string, profile2Id: string;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    tutor2Id = (await prisma.user.create({ data: { email: emails.tutor2, passwordHash, fullName: "Gia sư thứ hai", role: "TUTOR" } })).id;
    profile2Id = (await prisma.tutorProfile.create({ data: { userId: tutor2Id, hourlyRate: 150000 } })).id;
    await prisma.tutorSubject.create({ data: { tutorProfileId: profile2Id, subjectId } });
    await prisma.availability.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ tutorProfileId: profile2Id, dayOfWeek, startTime: "00:00", endTime: "23:59" })),
    });
  });

  const bookWith = (tutorProfileId: string, slot: { startTime: string; endTime: string }) =>
    outcome(bookingService.createBooking(studentId, { tutorProfileId, subjectId, ...slot }));

  it("học viên không đặt được hai gia sư trong cùng một giờ", async () => {
    const slot = futureSlot();
    const first = await bookWith(profileId, slot);
    const second = await bookWith(profile2Id, slot);
    show("một học viên, hai gia sư, cùng giờ", slot, ["ok", "Bạn đã có lịch học khác trong khung giờ này"], [first, second]);
    expect([first, second]).toEqual(["ok", "Bạn đã có lịch học khác trong khung giờ này"]);
  });

  it("gửi hai yêu cầu cùng lúc cũng chỉ tạo được một lịch", async () => {
    const slot = futureSlot();
    await Promise.all(Array.from({ length: 4 }, () => prisma.$queryRaw`SELECT pg_sleep(0.05)::text`));
    const results = await Promise.all([bookWith(profileId, slot), bookWith(profile2Id, slot)]);
    const created = results.filter((r) => r === "ok").length;
    show("hai gia sư, gửi cùng lúc", slot, 1, created);
    expect(created).toBe(1);
  });

  it("ký tự NUL trong dữ liệu gửi lên bị từ chối bằng 400, không phải lỗi máy chủ", async () => {
    const body = { email: "test.find.nul@studybridge.dev", password: PASSWORD, fullName: "a\u0000b", role: "STUDENT" };
    const res = await request(app).post("/api/auth/register").send(body);
    show("tên chứa ký tự NUL", { fullName: body.fullName }, 400, res.status);
    expect(res.status).toBe(400);
  });

  it("hồ sơ của gia sư đã bị khóa không mở được nữa", async () => {
    await prisma.user.update({ where: { id: tutor2Id }, data: { isActive: false } });
    const profile = await request(app).get(`/api/tutors/${profile2Id}`);
    const reviews = await request(app).get(`/api/tutors/${profile2Id}/reviews`);
    show("xem gia sư bị khóa", { profile2Id }, [404, 404], [profile.status, reviews.status]);
    expect([profile.status, reviews.status]).toEqual([404, 404]);
  });
});
