import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { withLock } from "../../lib/keyedLock";
import { formatVnTimestamp } from "../../lib/timezone";
import { buildPaymentUrl, getVnpayConfig, requestVnpayRefund, verifyVnpayQuery } from "../../lib/vnpay";
import { notifyUser } from "../../realtime/notify";

function priceVnd(hourlyRate: unknown, start: Date, end: Date): number {
  const hours = (end.getTime() - start.getTime()) / 3_600_000;
  return Math.round(Number(hourlyRate) * hours);
}

export async function createPaymentLink(studentId: string, bookingId: string, ipAddr: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { tutorProfile: true, payment: true },
  });
  if (!booking) throw new AppError(404, "Không tìm thấy lịch học");
  if (booking.studentId !== studentId) throw new AppError(403, "Đây không phải lịch học của bạn");
  // COMPLETED vẫn trả được: gia sư đánh dấu hoàn thành trước khi học viên trả thì không mất khoản phải thu.
  if (booking.status !== "CONFIRMED" && booking.status !== "COMPLETED") {
    throw new AppError(400, "Chỉ thanh toán được lịch đã được gia sư xác nhận");
  }
  if (booking.payment?.status === "PAID") throw new AppError(400, "Lịch này đã được thanh toán");

  const amount = priceVnd(booking.hourlyRate ?? booking.tutorProfile.hourlyRate, booking.startTime, booking.endTime);
  if (amount <= 0) throw new AppError(400, "Số tiền thanh toán không hợp lệ");

  // Mỗi lần bấm "Thanh toán" cần một mã tham chiếu mới: VNPay không cho lặp TxnRef trong cùng ngày.
  const now = new Date();
  const txnRef = `${booking.id.replace(/-/g, "")}${now.getTime()}`;

  await prisma.payment.upsert({
    where: { bookingId },
    create: {
      bookingId,
      amount,
      providerRef: txnRef,
      providerCreatedAt: formatVnTimestamp(now),
    },
    update: { amount, status: "PENDING", providerRef: txnRef, providerCreatedAt: formatVnTimestamp(now) },
  });

  const paymentUrl = buildPaymentUrl(getVnpayConfig(), {
    txnRef,
    amountVnd: amount,
    orderInfo: `Thanh toan lich hoc ${booking.id.slice(0, 8)}`,
    returnUrl: `${process.env.API_PUBLIC_URL ?? "http://localhost:4000"}/api/payments/vnpay/return`,
    ipAddr,
    now,
  });

  return { paymentUrl, amount };
}

export type ApplyOutcome =
  | { kind: "invalid-signature" }
  | { kind: "not-found" }
  | { kind: "amount-mismatch" }
  | { kind: "already-processed"; bookingId: string; success: boolean }
  | { kind: "applied"; bookingId: string; success: boolean; refunded?: boolean };

/**
 * Mã giao dịch có dạng <32 ký tự id lịch học><thời điểm tạo, mili giây>. Mỗi lần bấm "Thanh toán" sinh một mã mới,
 * nên người dùng trả bằng link mở trước đó vẫn phải tìm ra đúng lịch học (chữ ký đã được kiểm, mã là do ta sinh).
 */
function parseTxnRef(txnRef: string) {
  const match = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})(\d+)$/.exec(txnRef);
  if (!match) return null;
  const [, a, b, c, d, e, millis] = match;
  return { bookingId: `${a}-${b}-${c}-${d}-${e}`, createdAt: new Date(Number(millis)) };
}

async function findPayment(txnRef: string) {
  const include = { booking: { include: { tutorProfile: true, subject: true } } } as const;
  const current = await prisma.payment.findUnique({ where: { providerRef: txnRef }, include });
  if (current) return current;
  const parsed = parseTxnRef(txnRef);
  return parsed ? prisma.payment.findUnique({ where: { bookingId: parsed.bookingId }, include }) : null;
}

/**
 * Dùng chung cho IPN và Return URL, an toàn khi gọi lặp: chỉ chuyển PENDING -> PAID đúng một lần.
 */
export async function applyVnpayResult(query: Record<string, unknown>): Promise<ApplyOutcome> {
  const cfg = getVnpayConfig();
  if (!verifyVnpayQuery(query, cfg.hashSecret)) return { kind: "invalid-signature" };

  const txnRef = String(query.vnp_TxnRef ?? "");
  const found = await findPayment(txnRef);
  if (!found) return { kind: "not-found" };
  return withLock(`booking:${found.bookingId}`, () => recordResult(query, txnRef));
}

async function recordResult(query: Record<string, unknown>, txnRef: string): Promise<ApplyOutcome> {
  // Đọc lại sau khi giữ khoá: trạng thái có thể vừa đổi (vd lịch vừa bị huỷ).
  const payment = await findPayment(txnRef);
  if (!payment) return { kind: "not-found" };

  if (Number(query.vnp_Amount) !== Math.round(Number(payment.amount)) * 100) {
    return { kind: "amount-mismatch" };
  }

  const bookingId = payment.bookingId;
  const success = query.vnp_ResponseCode === "00" && query.vnp_TransactionStatus === "00";
  if (payment.status !== "PENDING") {
    if (success && payment.providerRef !== txnRef) {
      console.error(`Booking ${bookingId} paid twice: extra VNPay transaction ${txnRef} needs a manual refund`);
    }
    return { kind: "already-processed", bookingId, success: payment.status === "PAID" };
  }

  if (!success) return { kind: "applied", bookingId, success: false };

  const parsed = parseTxnRef(txnRef);
  const claimed = await prisma.payment.updateMany({
    where: { id: payment.id, status: "PENDING" },
    data: {
      status: "PAID",
      providerTxnNo: String(query.vnp_TransactionNo ?? ""),
      paidAt: new Date(),
      // Ghi lại đúng giao dịch đã trả (có thể là link cũ) để hoàn tiền tra được trên VNPay.
      providerRef: txnRef,
      ...(parsed && payment.providerRef !== txnRef ? { providerCreatedAt: formatVnTimestamp(parsed.createdAt) } : {}),
    },
  });
  if (claimed.count === 0) return { kind: "already-processed", bookingId, success: true };

  // Lịch bị huỷ trong lúc người học đang ở trang VNPay: nhận tiền xong thì trả lại ngay.
  if (payment.booking.status === "CANCELLED") {
    try {
      await refundIfPaid(bookingId, payment.booking.studentId);
      return { kind: "applied", bookingId, success: true, refunded: true };
    } catch (err) {
      console.error(`Booking ${bookingId} is cancelled but the refund failed, refund it manually`, err);
      return { kind: "applied", bookingId, success: true };
    }
  }

  const label = payment.booking.subject.name;
  notifyUser(payment.booking.studentId, {
    type: "payment:paid",
    message: `Thanh toán lịch học ${label} thành công`,
    bookingId,
  });
  notifyUser(payment.booking.tutorProfile.userId, {
    type: "payment:paid",
    message: `Học viên đã thanh toán lịch học ${label}`,
    bookingId,
  });
  return { kind: "applied", bookingId, success: true };
}

export async function handleIpn(query: Record<string, unknown>) {
  try {
    const outcome = await applyVnpayResult(query);
    switch (outcome.kind) {
      case "invalid-signature":
        return { RspCode: "97", Message: "Invalid signature" };
      case "not-found":
        return { RspCode: "01", Message: "Order not found" };
      case "amount-mismatch":
        return { RspCode: "04", Message: "invalid amount" };
      case "already-processed":
        return { RspCode: "02", Message: "Order already confirmed" };
      case "applied":
        return { RspCode: "00", Message: "Confirm Success" };
    }
  } catch (err) {
    console.error(err);
    return { RspCode: "99", Message: "Unknown error" };
  }
}

/** Gọi trước khi huỷ booking: nếu đã thanh toán thì hoàn tiền qua VNPay, thất bại thì không cho huỷ. */
export async function refundIfPaid(bookingId: string, requestedBy: string) {
  const payment = await prisma.payment.findUnique({ where: { bookingId } });
  if (!payment || payment.status !== "PAID") return;

  if (!payment.providerRef || !payment.providerTxnNo || !payment.providerCreatedAt) {
    throw new AppError(500, "Thiếu thông tin giao dịch VNPay để hoàn tiền");
  }

  const result = await requestVnpayRefund(getVnpayConfig(), {
    txnRef: payment.providerRef,
    amountVnd: Math.round(Number(payment.amount)),
    transactionNo: payment.providerTxnNo,
    transactionDate: payment.providerCreatedAt,
    createBy: requestedBy,
    orderInfo: `Hoan tien lich hoc ${bookingId.slice(0, 8)}`,
    ipAddr: "127.0.0.1",
    now: new Date(),
  });
  if (!result.accepted) {
    throw new AppError(502, `VNPay không hoàn tiền được (mã ${result.responseCode}: ${result.message})`);
  }

  await prisma.payment.update({ where: { id: payment.id }, data: { status: "REFUNDED" } });
}
