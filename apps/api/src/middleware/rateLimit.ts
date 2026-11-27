import { Router } from "express";
import rateLimit from "express-rate-limit";

const MINUTE = 60_000;

function limiter(windowMs: number, limit: number, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "TooManyRequests", message: "Bạn thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại." },
  });
}

/**
 * Giới hạn theo IP cho các endpoint xác thực. Bộ đếm nằm trong bộ nhớ của tiến trình: đủ cho 1 instance,
 * khi chạy nhiều instance phải chuyển sang store dùng chung (vd Redis).
 */
export function authRateLimiter(): Router {
  const router = Router();
  // Chỉ đếm lần đăng nhập THẤT BẠI: người dùng bình thường không bị chặn, dò mật khẩu thì bị
  router.post("/login", limiter(15 * MINUTE, 10, true));
  router.post("/register", limiter(60 * MINUTE, 20));
  router.post("/refresh", limiter(15 * MINUTE, 100));
  return router;
}
