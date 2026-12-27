import { io, Socket } from "socket.io-client";
import { readTokens, refreshSession } from "./session";

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

let socket: Socket | null = null;

/**
 * 1 kết nối Socket.io duy nhất dùng chung cho cả app — không tạo mới mỗi lần
 * một component cần dùng, để tránh mở hàng chục kết nối song song không cần thiết.
 */
export function getSocket(accessToken: string): Socket {
  // Trả về cả khi đang kết nối: tạo lại lúc đó làm mất các listener đã gắn (vd chuông thông báo).
  if (socket) return socket;

  const created = io(SOCKET_URL, {
    // Hàm, để mỗi lần kết nối lại dùng token mới nhất
    auth: (send) => send({ token: readTokens()?.accessToken ?? accessToken }),
    autoConnect: true,
  });
  let retried = false;
  created.on("connect", () => {
    retried = false;
  });
  // Server từ chối token thì socket.io không tự thử lại: gia hạn rồi kết nối lại một lần.
  created.on("connect_error", async () => {
    if (created.active || retried) return;
    retried = true;
    if (await refreshSession()) created.connect();
  });
  socket = created;
  return created;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
