import { getIo } from "./io";

export type NotificationPayload = {
  type:
    | "booking:created"
    | "booking:confirmed"
    | "booking:cancelled"
    | "booking:completed"
    | "message:new"
    | "payment:paid"
    | "payment:refunded"
    | "review:new";
  message: string;
  bookingId: string;
};

/** Đẩy 1 thông báo tới đúng user đó, mọi tab/thiết bị họ đang mở (nếu đang online). */
export function notifyUser(userId: string, payload: NotificationPayload) {
  getIo()?.to(`user:${userId}`).emit("notification:new", payload);
}

export function isUserOnline(userId: string): boolean {
  const io = getIo();
  if (!io) return false;
  const room = io.sockets.adapter.rooms.get(`user:${userId}`);
  return !!room && room.size > 0;
}
