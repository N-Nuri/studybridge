import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { withLock } from "../../lib/keyedLock";
import { toVnWallClock } from "../../lib/timezone";
import { notifyUser } from "../../realtime/notify";
import { refundIfPaid } from "../payments/payment.service";
import { CreateBookingInput } from "./booking.validation";

async function assertWithinTutorAvailability(tutorProfileId: string, start: Date, end: Date) {
  const startClock = toVnWallClock(start);
  const endClock = toVnWallClock(end);

  if (startClock.dayOfWeek !== endClock.dayOfWeek) {
    throw new AppError(400, "Buổi học không được kéo dài qua nửa đêm");
  }

  const slots = await prisma.availability.findMany({
    where: { tutorProfileId, dayOfWeek: startClock.dayOfWeek },
  });

  const fits = slots.some((slot) => slot.startTime <= startClock.time && slot.endTime >= endClock.time);
  if (!fits) {
    throw new AppError(400, "Khung giờ này nằm ngoài giờ rảnh gia sư đã đăng ký");
  }
}

async function assertNoConflict(tutorProfileId: string, start: Date, end: Date) {
  // Hai khoảng [start,end) giao nhau khi: cái này bắt đầu trước khi cái kia kết thúc,
  // và cái này kết thúc sau khi cái kia bắt đầu.
  const conflict = await prisma.booking.findFirst({
    where: {
      tutorProfileId,
      status: { in: ["PENDING", "CONFIRMED"] },
      startTime: { lt: end },
      endTime: { gt: start },
    },
  });
  if (conflict) {
    throw new AppError(409, "Gia sư đã có lịch khác trong khung giờ này");
  }
}

async function assertStudentFree(studentId: string, start: Date, end: Date) {
  // Một người không thể học 1-kèm-1 với hai gia sư cùng lúc.
  const conflict = await prisma.booking.findFirst({
    where: { studentId, status: { in: ["PENDING", "CONFIRMED"] }, startTime: { lt: end }, endTime: { gt: start } },
  });
  if (conflict) {
    throw new AppError(409, "Bạn đã có lịch học khác trong khung giờ này");
  }
}

export async function createBooking(studentId: string, input: CreateBookingInput) {
  const start = new Date(input.startTime);
  const end = new Date(input.endTime);

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { id: input.tutorProfileId },
    include: { tutorSubjects: true, user: { select: { isActive: true } } },
  });
  if (!tutorProfile) {
    throw new AppError(404, "Không tìm thấy gia sư");
  }
  if (!tutorProfile.user.isActive) {
    throw new AppError(400, "Gia sư này hiện không nhận lịch");
  }
  if (tutorProfile.userId === studentId) {
    throw new AppError(400, "Bạn không thể tự đặt lịch với chính mình");
  }

  const teachesSubject = tutorProfile.tutorSubjects.some((ts) => ts.subjectId === input.subjectId);
  if (!teachesSubject) {
    throw new AppError(400, "Gia sư này không dạy môn học đã chọn");
  }

  await assertWithinTutorAvailability(tutorProfile.id, start, end);

  // Kiểm tra trùng giờ và tạo lịch phải đi liền nhau, không để yêu cầu khác chen vào giữa.
  // Khoá theo học viên trước rồi mới tới gia sư: mọi yêu cầu lấy khoá cùng một thứ tự nên không chờ lẫn nhau.
  const booking = await withLock(`student:${studentId}`, () =>
    withLock(`tutor:${tutorProfile.id}`, async () => {
      await assertNoConflict(tutorProfile.id, start, end);
      await assertStudentFree(studentId, start, end);
      return prisma.booking.create({
        data: {
          studentId,
          tutorProfileId: tutorProfile.id,
          subjectId: input.subjectId,
          startTime: start,
          endTime: end,
          hourlyRate: tutorProfile.hourlyRate,
        },
        include: {
          subject: true,
          tutorProfile: { include: { user: { select: { id: true, fullName: true } } } },
          student: { select: { id: true, fullName: true } },
        },
      });
    }),
  );

  notifyUser(tutorProfile.userId, {
    type: "booking:created",
    message: `${booking.student.fullName} vừa đặt lịch học ${booking.subject.name}`,
    bookingId: booking.id,
  });

  return booking;
}

const bookingInclude = {
  subject: true,
  tutorProfile: { include: { user: { select: { id: true, fullName: true } } } },
  student: { select: { id: true, fullName: true } },
  payment: { select: { status: true, amount: true } },
  review: { select: { rating: true } },
} as const;

export async function listMyBookings(userId: string, role: "STUDENT" | "TUTOR" | "ADMIN") {
  if (role === "TUTOR") {
    const profile = await prisma.tutorProfile.findUnique({ where: { userId } });
    if (!profile) return [];
    return prisma.booking.findMany({
      where: { tutorProfileId: profile.id },
      include: bookingInclude,
      orderBy: { startTime: "desc" },
    });
  }

  return prisma.booking.findMany({
    where: { studentId: userId },
    include: bookingInclude,
    orderBy: { startTime: "desc" },
  });
}

async function getBookingOrThrow(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { tutorProfile: true },
  });
  if (!booking) throw new AppError(404, "Không tìm thấy lịch học");
  return booking;
}

// Xác nhận, hoàn thành, huỷ và ghi nhận thanh toán của cùng một lịch chạy lần lượt.
export function confirmBooking(tutorUserId: string, bookingId: string) {
  return withLock(`booking:${bookingId}`, () => confirm(tutorUserId, bookingId));
}

async function confirm(tutorUserId: string, bookingId: string) {
  const booking = await getBookingOrThrow(bookingId);
  if (booking.tutorProfile.userId !== tutorUserId) {
    throw new AppError(403, "Đây không phải lịch dạy của bạn");
  }
  if (booking.status !== "PENDING") {
    throw new AppError(400, `Không thể xác nhận booking đang ở trạng thái ${booking.status}`);
  }
  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: { status: "CONFIRMED" },
    include: bookingInclude,
  });
  notifyUser(updated.studentId, {
    type: "booking:confirmed",
    message: `Lịch học ${updated.subject.name} của bạn đã được xác nhận`,
    bookingId: updated.id,
  });
  return updated;
}

export function completeBooking(tutorUserId: string, bookingId: string) {
  return withLock(`booking:${bookingId}`, () => complete(tutorUserId, bookingId));
}

async function complete(tutorUserId: string, bookingId: string) {
  const booking = await getBookingOrThrow(bookingId);
  if (booking.tutorProfile.userId !== tutorUserId) {
    throw new AppError(403, "Đây không phải lịch dạy của bạn");
  }
  if (booking.status !== "CONFIRMED") {
    throw new AppError(400, `Không thể hoàn thành booking đang ở trạng thái ${booking.status}`);
  }
  if (booking.endTime > new Date()) {
    throw new AppError(400, "Chưa thể hoàn thành buổi học chưa kết thúc");
  }
  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: { status: "COMPLETED" },
    include: bookingInclude,
  });
  notifyUser(updated.studentId, {
    type: "booking:completed",
    message: `Buổi học ${updated.subject.name} đã được đánh dấu hoàn thành`,
    bookingId: updated.id,
  });
  return updated;
}

export function cancelBooking(userId: string, bookingId: string, options: { byAdmin?: boolean } = {}) {
  return withLock(`booking:${bookingId}`, () => cancel(userId, bookingId, options.byAdmin ?? false));
}

async function cancel(userId: string, bookingId: string, byAdmin: boolean) {
  const booking = await getBookingOrThrow(bookingId);
  const isStudent = booking.studentId === userId;
  const isTutor = booking.tutorProfile.userId === userId;
  if (!isStudent && !isTutor) {
    throw new AppError(403, "Bạn không liên quan tới booking này");
  }
  if (booking.status === "COMPLETED" || booking.status === "CANCELLED") {
    throw new AppError(400, `Không thể huỷ booking đang ở trạng thái ${booking.status}`);
  }
  // Buổi đã bắt đầu mà học viên tự huỷ được thì học xong vẫn lấy lại được tiền. Gia sư (hoặc admin) vẫn huỷ được.
  if (isStudent && !byAdmin && booking.status === "CONFIRMED" && booking.startTime <= new Date()) {
    throw new AppError(400, "Buổi học đã bắt đầu nên bạn không thể tự huỷ. Hãy nhắn gia sư nếu buổi học không diễn ra.");
  }

  // Hoàn tiền trước khi đổi trạng thái: hoàn tiền lỗi thì lịch vẫn giữ nguyên, tiền không bị "mắc kẹt".
  await refundIfPaid(bookingId, userId);
  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: { status: "CANCELLED" },
    include: bookingInclude,
  });
  // Báo cho phía còn lại, không phải người vừa bấm huỷ.
  const otherUserId = isStudent ? booking.tutorProfile.userId : booking.studentId;
  notifyUser(otherUserId, {
    type: "booking:cancelled",
    message: `Lịch học ${updated.subject.name} đã bị huỷ`,
    bookingId: updated.id,
  });
  return updated;
}
