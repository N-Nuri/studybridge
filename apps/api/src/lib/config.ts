// Đọc cấu hình bảo mật từ biến môi trường. Nguyên tắc "fail fast": chạy production mà cấu hình
// thiếu hoặc yếu thì dừng ngay lúc khởi động, thay vì âm thầm chạy bằng giá trị ai cũng biết.

type Env = Record<string, string | undefined>;

const DEV_ACCESS_SECRET = "dev-access-secret";
const DEV_REFRESH_SECRET = "dev-refresh-secret";
const MIN_SECRET_LENGTH = 32;
const DEFAULT_WEB_ORIGIN = "http://localhost:3000";

export function isProduction(env: Env = process.env): boolean {
  return env.NODE_ENV === "production";
}

function checkSecret(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is required in production`);
  // Chuỗi mẫu trong .env.example / .env của dev bắt đầu bằng "change-me" hoặc "dev-"
  if (/^(change-me|dev-)/i.test(value)) throw new Error(`${name} is still a placeholder value`);
  if (value.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  return value;
}

export function getJwtSecrets(env: Env = process.env): { access: string; refresh: string } {
  if (!isProduction(env)) {
    return {
      access: env.JWT_ACCESS_SECRET || DEV_ACCESS_SECRET,
      refresh: env.JWT_REFRESH_SECRET || DEV_REFRESH_SECRET,
    };
  }
  const access = checkSecret("JWT_ACCESS_SECRET", env.JWT_ACCESS_SECRET);
  const refresh = checkSecret("JWT_REFRESH_SECRET", env.JWT_REFRESH_SECRET);
  // Trùng nhau thì refresh token (sống 7 ngày) dùng được như access token
  if (access === refresh) throw new Error("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different");
  return { access, refresh };
}

/** Các origin của trình duyệt được phép gọi API. WEB_ORIGIN nhận nhiều giá trị, cách nhau bằng dấu phẩy. */
export function getWebOrigins(env: Env = process.env): string[] {
  const origins = (env.WEB_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, "")) // header Origin không bao giờ có "/" ở cuối
    .filter(Boolean);
  if (origins.length > 0) {
    if (origins.includes("*")) throw new Error('WEB_ORIGIN must list explicit origins, not "*"');
    return origins;
  }
  if (isProduction(env)) throw new Error("WEB_ORIGIN is required in production");
  return [DEFAULT_WEB_ORIGIN];
}

/** Bật ở production; ở dev/test tắt để chạy test lặp lại không bị chặn, trừ khi đặt RATE_LIMIT=on. */
export function isRateLimitEnabled(env: Env = process.env): boolean {
  return isProduction(env) || env.RATE_LIMIT === "on";
}
