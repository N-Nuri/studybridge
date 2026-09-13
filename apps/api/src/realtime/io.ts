import type { Server } from "socket.io";

/**
 * Service layer (booking.service.ts...) cần đẩy sự kiện real-time nhưng không nên
 * phụ thuộc trực tiếp vào cách Socket.io được khởi tạo trong index.ts — singleton
 * nhỏ này là điểm trung gian duy nhất giữ tham chiếu tới io.
 */
let ioInstance: Server | null = null;

export function setIo(io: Server) {
  ioInstance = io;
}

export function getIo(): Server | null {
  return ioInstance;
}
