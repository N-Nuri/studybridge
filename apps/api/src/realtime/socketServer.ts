import type { Server as HttpServer } from "http";
import { Server, Socket } from "socket.io";
import { getWebOrigins } from "../lib/config";
import { verifyAccessToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";
import { setIo } from "./io";

type SocketUser = { userId: string; role: "STUDENT" | "TUTOR" | "ADMIN" };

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

    socket.on("chat:join", async ({ bookingId }: { bookingId: string }, ack?: (res: unknown) => void) => {
      const allowed = await isBookingParticipant(bookingId, user.userId);
      if (!allowed) {
        return ack?.({ ok: false, error: "Not a participant of this booking" });
      }
      socket.join(`booking:${bookingId}`);
      ack?.({ ok: true });
    });

    socket.on("chat:leave", ({ bookingId }: { bookingId: string }) => {
      socket.leave(`booking:${bookingId}`);
    });

    socket.on("chat:typing", ({ bookingId, isTyping }: { bookingId: string; isTyping: boolean }) => {
      socket.to(`booking:${bookingId}`).emit("chat:typing", { userId: user.userId, isTyping });
    });
  });

  setIo(io);
  return io;
}
