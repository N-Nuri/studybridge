import "dotenv/config";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { AppError } from "../src/lib/AppError";
import { signQuery } from "../src/lib/vnpay";
import * as paymentService from "../src/modules/payments/payment.service";
import * as bookingService from "../src/modules/bookings/booking.service";

const SECRET = "TESTSECRETTESTSECRETTESTSECRET12";
const tutorEmail = "test.pay.tutor@studybridge.dev";
const studentEmail = "test.pay.student@studybridge.dev";
const otherEmail = "test.pay.other@studybridge.dev";

let tutorUserId: string;
let studentUserId: string;
let otherUserId: string;
let tutorProfileId: string;
let subjectId: string;
const bookingIds: string[] = [];

async function makeBooking(status: "PENDING" | "CONFIRMED", startIso: string) {
  const start = new Date(startIso);
  const booking = await prisma.booking.create({
    data: {
      studentId: studentUserId,
      tutorProfileId,
      subjectId,
      status,
      startTime: start,
      endTime: new Date(start.getTime() + 3_600_000),
    },
  });
  bookingIds.push(booking.id);
  return booking;
}

function vnpayReturn(txnRef: string, overrides: Record<string, string> = {}) {
  const params = {
    vnp_Amount: "12000000",
    vnp_ResponseCode: "00",
    vnp_TransactionNo: "14012345",
    vnp_TransactionStatus: "00",
    vnp_TxnRef: txnRef,
    ...overrides,
  };
  return Object.fromEntries(new URLSearchParams(signQuery(params, SECRET)));
}

function signedRefundResponse(fields: Record<string, string>) {
  const order = [
    "vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode", "vnp_TxnRef",
    "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo", "vnp_TransactionType",
    "vnp_TransactionStatus", "vnp_OrderInfo",
  ];
  const data = order.map((k) => fields[k] ?? "").join("|");
  const hash = crypto.createHmac("sha512", SECRET).update(data).digest("hex");
  return { ...fields, vnp_SecureHash: hash };
}

function mockRefundApi(fields: Record<string, string>) {
  return jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => signedRefundResponse(fields),
  } as Response);
}

describe("payment.service (VNPay)", () => {
  beforeAll(async () => {
    process.env.VNPAY_TMN_CODE = "TESTCODE";
    process.env.VNPAY_HASH_SECRET = SECRET;
    process.env.VNPAY_PAY_URL = "https://sandbox.example/pay";
    process.env.VNPAY_API_URL = "https://sandbox.example/api";

    await prisma.user.deleteMany({ where: { email: { in: [tutorEmail, studentEmail, otherEmail] } } });
    const passwordHash = await bcrypt.hash("password123", 10);
    tutorUserId = (await prisma.user.create({ data: { email: tutorEmail, passwordHash, fullName: "Pay Tutor", role: "TUTOR" } })).id;
    studentUserId = (await prisma.user.create({ data: { email: studentEmail, passwordHash, fullName: "Pay Student", role: "STUDENT" } })).id;
    otherUserId = (await prisma.user.create({ data: { email: otherEmail, passwordHash, fullName: "Pay Other", role: "STUDENT" } })).id;

    subjectId = (await prisma.subject.upsert({ where: { name: "Toán học" }, update: {}, create: { name: "Toán học" } })).id;
    tutorProfileId = (await prisma.tutorProfile.create({ data: { userId: tutorUserId, hourlyRate: 120000 } })).id;
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.tutorProfile.deleteMany({ where: { id: tutorProfileId } });
    await prisma.user.deleteMany({ where: { email: { in: [tutorEmail, studentEmail, otherEmail] } } });
    await prisma.$disconnect();
  });

  it("only allows paying a booking the tutor has confirmed", async () => {
    const pending = await makeBooking("PENDING", "2031-01-06T11:00:00.000Z");
    await expect(paymentService.createPaymentLink(studentUserId, pending.id, "127.0.0.1")).rejects.toThrow(AppError);
  });

  it("only lets the student who owns the booking pay for it", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-01-13T11:00:00.000Z");
    await expect(paymentService.createPaymentLink(otherUserId, confirmed.id, "127.0.0.1")).rejects.toThrow(AppError);
  });

  it("prices the payment from hourly rate x duration", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-01-20T11:00:00.000Z");
    const { amount, paymentUrl } = await paymentService.createPaymentLink(studentUserId, confirmed.id, "127.0.0.1");
    expect(amount).toBe(120000);
    expect(paymentUrl).toContain("vnp_Amount=12000000");
  });

  it("marks the payment PAID once, and treats a replay as already processed", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-01-27T11:00:00.000Z");
    await paymentService.createPaymentLink(studentUserId, confirmed.id, "127.0.0.1");
    const ref = (await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } })).providerRef!;

    const first = await paymentService.applyVnpayResult(vnpayReturn(ref));
    expect(first).toMatchObject({ kind: "applied", success: true });
    const paid = await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } });
    expect(paid.status).toBe("PAID");
    expect(paid.providerTxnNo).toBe("14012345");

    const replay = await paymentService.applyVnpayResult(vnpayReturn(ref));
    expect(replay).toMatchObject({ kind: "already-processed", success: true });
  });

  it("rejects a forged signature, an unknown reference, and a mismatched amount", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-02-03T11:00:00.000Z");
    await paymentService.createPaymentLink(studentUserId, confirmed.id, "127.0.0.1");
    const ref = (await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } })).providerRef!;

    const forged = { ...vnpayReturn(ref), vnp_Amount: "100" };
    expect((await paymentService.applyVnpayResult(forged)).kind).toBe("invalid-signature");
    expect((await paymentService.applyVnpayResult(vnpayReturn("does-not-exist"))).kind).toBe("not-found");
    expect((await paymentService.applyVnpayResult(vnpayReturn(ref, { vnp_Amount: "100" }))).kind).toBe("amount-mismatch");

    const still = await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } });
    expect(still.status).toBe("PENDING");
  });

  it("leaves the payment PENDING when the bank reports a failure, so the student can retry", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-02-10T11:00:00.000Z");
    await paymentService.createPaymentLink(studentUserId, confirmed.id, "127.0.0.1");
    const ref = (await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } })).providerRef!;

    const outcome = await paymentService.applyVnpayResult(vnpayReturn(ref, { vnp_ResponseCode: "24", vnp_TransactionStatus: "02" }));
    expect(outcome).toMatchObject({ kind: "applied", success: false });
    const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } });
    expect(payment.status).toBe("PENDING");
  });

  it("answers the IPN with the codes VNPay documents", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-02-17T11:00:00.000Z");
    await paymentService.createPaymentLink(studentUserId, confirmed.id, "127.0.0.1");
    const ref = (await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } })).providerRef!;

    expect((await paymentService.handleIpn({ vnp_TxnRef: ref })).RspCode).toBe("97");
    expect((await paymentService.handleIpn(vnpayReturn("nope"))).RspCode).toBe("01");
    expect((await paymentService.handleIpn(vnpayReturn(ref, { vnp_Amount: "5" }))).RspCode).toBe("04");
    expect((await paymentService.handleIpn(vnpayReturn(ref))).RspCode).toBe("00");
    expect((await paymentService.handleIpn(vnpayReturn(ref))).RspCode).toBe("02");
  });

  async function paidBooking(startIso: string) {
    const confirmed = await makeBooking("CONFIRMED", startIso);
    await paymentService.createPaymentLink(studentUserId, confirmed.id, "127.0.0.1");
    const ref = (await prisma.payment.findUniqueOrThrow({ where: { bookingId: confirmed.id } })).providerRef!;
    await paymentService.applyVnpayResult(vnpayReturn(ref));
    return confirmed;
  }

  it("refunds through VNPay when a paid booking is cancelled", async () => {
    const booking = await paidBooking("2031-02-24T11:00:00.000Z");
    const fetchSpy = mockRefundApi({
      vnp_ResponseId: "r1", vnp_Command: "refund", vnp_ResponseCode: "00", vnp_Message: "Refund Success",
      vnp_TmnCode: "TESTCODE", vnp_Amount: "12000000", vnp_TransactionType: "02", vnp_TransactionStatus: "00",
    });

    const cancelled = await bookingService.cancelBooking(studentUserId, booking.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const sent = JSON.parse((fetchSpy.mock.calls[0][1] as RequestInit).body as string);
    expect(sent).toMatchObject({ vnp_Command: "refund", vnp_TransactionType: "02", vnp_Amount: "12000000" });
    const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: booking.id } });
    expect(payment.status).toBe("REFUNDED");
  });

  it("keeps the booking and the money untouched when VNPay refuses the refund", async () => {
    const booking = await paidBooking("2031-03-03T11:00:00.000Z");
    mockRefundApi({
      vnp_ResponseId: "r2", vnp_Command: "refund", vnp_ResponseCode: "94", vnp_Message: "Duplicate refund",
      vnp_TmnCode: "TESTCODE", vnp_Amount: "12000000", vnp_TransactionType: "02", vnp_TransactionStatus: "09",
    });

    await expect(bookingService.cancelBooking(studentUserId, booking.id)).rejects.toThrow(AppError);
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    const payment = await prisma.payment.findUniqueOrThrow({ where: { bookingId: booking.id } });
    expect(after.status).toBe("CONFIRMED");
    expect(payment.status).toBe("PAID");
  });

  it("cancels an unpaid booking without calling VNPay at all", async () => {
    const confirmed = await makeBooking("CONFIRMED", "2031-03-10T11:00:00.000Z");
    const fetchSpy = jest.spyOn(global, "fetch");
    const cancelled = await bookingService.cancelBooking(studentUserId, confirmed.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
