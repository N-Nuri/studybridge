import type { Server as HttpServer } from "http";
import { Server, Socket } from "socket.io";
import { getWebOrigins } from "../lib/config";
import { verifyAccessToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";
import { setIo } from "./io";

type SocketUser = { userId: string; role: "STUDENT" | "TUTOR" | "ADMIN" };

/** Dữ liệu client gửi lên là tuỳ ý: thiếu hay sai kiểu mà đọc thẳng thì lỗi ném ra làm dừng cả tiến trình. */
function bookingIdOf(payload: unknown): string | null {
  const id = (payload as { bookingId?: unknown } | null | undefined)?.bookingId;
  return typeof id === "string" ? id : null;
}

async function isBookingParticipant(bookingId: string, userId: string): Promise<boolean> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { tutorProfile: true },
  });
  if (!booking) return false;
  return booking.studentId === userId || booking.tutorProfile.userId === userId;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: getWebOrigins() },
  });

  // Middleware xác thực: chạy 1 lần lúc client kết nối, không phải cho từng sự kiện —
  // khác với authenticate() middleware của Express chạy lại mỗi request.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") {
      return next(new Error("Missing token"));
    }
    try {
      const payload = verifyAccessToken(token);
      const account = await prisma.user.findUnique({ where: { id: payload.userId }, select: { isActive: true } });
      if (!account?.isActive) return next(new Error("Account is deactivated"));
      (socket.data as { user: SocketUser }).user = payload;
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const user = (socket.data as { user: SocketUser }).user;

    // Mọi kết nối của user này (nhiều tab, nhiều thiết bị) đều vào chung 1 room riêng —
    // đây là cách notifyUser() nhắm đúng người mà không cần biết socket id cụ thể.
    socket.join(`user:${user.userId}`);

    socket.on("chat:join", async (payload: unknown, ack?: unknown) => {
      const reply = (res: unknown) => {
        if (typeof ack === "function") ack(res);
      };
      try {
        const bookingId = bookingIdOf(payload);
        if (!bookingId || !(await isBookingParticipant(bookingId, user.userId))) {
          return reply({ ok: false, error: "Not a participant of this booking" });
        }
        socket.join(`booking:${bookingId}`);
        reply({ ok: true });
      } catch (err) {
        console.error(err);
        reply({ ok: false, error: "Could not join the chat" });
      }
    });

    socket.on("chat:leave", (payload: unknown) => {
      const bookingId = bookingIdOf(payload);
      if (bookingId) socket.leave(`booking:${bookingId}`);
    });

    socket.on("chat:typing", (payload: unknown) => {
      const bookingId = bookingIdOf(payload);
      // Chỉ người đã vào phòng (đã kiểm tra là người trong lịch) mới phát được trạng thái đang nhập.
      if (!bookingId || !socket.rooms.has(`booking:${bookingId}`)) return;
      const isTyping = (payload as { isTyping?: unknown }).isTyping === true;
      socket.to(`booking:${bookingId}`).emit("chat:typing", { userId: user.userId, isTyping });
    });
  });

  setIo(io);
  return io;
}
