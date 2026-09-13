import { io, Socket } from "socket.io-client";

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

let socket: Socket | null = null;

/**
 * 1 kết nối Socket.io duy nhất dùng chung cho cả app — không tạo mới mỗi lần
 * một component cần dùng, để tránh mở hàng chục kết nối song song không cần thiết.
 */
export function getSocket(accessToken: string): Socket {
  if (socket && socket.connected) return socket;

  if (socket) {
    socket.disconnect();
  }

  socket = io(SOCKET_URL, {
    auth: { token: accessToken },
    autoConnect: true,
  });

  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
