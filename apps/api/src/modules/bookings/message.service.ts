import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { getIo } from "../../realtime/io";
import { notifyUser } from "../../realtime/notify";
import { SendMessageInput } from "./message.validation";

async function assertParticipantAndGetBooking(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { tutorProfile: true },
  });
  if (!booking) throw new AppError(404, "Không tìm thấy lịch học");
  const isParticipant = booking.studentId === userId || booking.tutorProfile.userId === userId;
  if (!isParticipant) throw new AppError(403, "Bạn không liên quan tới booking này");
  return booking;
}

export async function listMessages(userId: string, bookingId: string) {
  await assertParticipantAndGetBooking(userId, bookingId);
  return prisma.message.findMany({
    where: { bookingId },
    orderBy: { sentAt: "asc" },
    include: { sender: { select: { id: true, fullName: true } } },
  });
}

export async function sendMessage(userId: string, bookingId: string, input: SendMessageInput) {
  const booking = await assertParticipantAndGetBooking(userId, bookingId);

  const message = await prisma.message.create({
    data: { bookingId, senderId: userId, content: input.content },
    include: { sender: { select: { id: true, fullName: true } } },
  });

  // Đẩy ngay cho ai đang mở phòng chat này (real-time) — không đợi họ tải lại trang.
  getIo()?.to(`booking:${bookingId}`).emit("chat:message", { message });

  // Thông báo cho phía còn lại dù họ có đang mở phòng chat hay không.
  const otherUserId = booking.studentId === userId ? booking.tutorProfile.userId : booking.studentId;
  notifyUser(otherUserId, {
    type: "message:new",
    message: `${message.sender.fullName} vừa gửi tin nhắn mới`,
    bookingId,
  });

  return message;
}
