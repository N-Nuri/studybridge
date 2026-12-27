import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { formatVnTimestamp } from "../../lib/timezone";
import { buildInvoicePdf } from "./invoice.pdf";

export async function getInvoicePdf(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      payment: true,
      subject: true,
      student: { select: { fullName: true } },
      tutorProfile: { include: { user: { select: { fullName: true } } } },
    },
  });
  if (!booking) throw new AppError(404, "Không tìm thấy lịch học");

  const isParticipant = booking.studentId === userId || booking.tutorProfile.userId === userId;
  if (!isParticipant) throw new AppError(403, "Bạn không liên quan tới booking này");

  const payment = booking.payment;
  const settled = payment && (payment.status === "PAID" || payment.status === "REFUNDED");
  if (!payment || !settled || !payment.paidAt || !payment.providerTxnNo) {
    throw new AppError(404, "Lịch này chưa có thanh toán thành công để xuất hóa đơn");
  }

  const invoiceNo = `SB-${formatVnTimestamp(payment.paidAt).slice(0, 8)}-${payment.id.slice(0, 8).toUpperCase()}`;
  const pdf = await buildInvoicePdf({
    invoiceNo,
    paidAt: payment.paidAt,
    status: payment.status as "PAID" | "REFUNDED",
    studentName: booking.student.fullName,
    tutorName: booking.tutorProfile.user.fullName,
    subjectName: booking.subject.name,
    start: booking.startTime,
    end: booking.endTime,
    hourlyRate: Number(booking.hourlyRate ?? booking.tutorProfile.hourlyRate),
    amount: Number(payment.amount),
    vnpayTxnNo: payment.providerTxnNo,
  });

  return { filename: `${invoiceNo}.pdf`, pdf };
}
