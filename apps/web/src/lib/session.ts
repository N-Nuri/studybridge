// Token đăng nhập lưu trong trình duyệt, và việc đổi refresh token lấy cặp token mới khi access token hết hạn.
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const TOKENS_KEY = "studybridge_tokens";
export const USER_KEY = "studybridge_user";
export const SESSION_EXPIRED_EVENT = "studybridge:session-expired";

export type Tokens = { accessToken: string; refreshToken: string };

export function readTokens(): Tokens | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(TOKENS_KEY);
  return raw ? (JSON.parse(raw) as Tokens) : null;
}

export function writeTokens(tokens: Tokens | null) {
  if (tokens) {
    window.localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
  } else {
    window.localStorage.removeItem(TOKENS_KEY);
  }
}

let refreshing: Promise<string | null> | null = null;

/** Trả về access token mới, hoặc null nếu phiên đã hết hẳn. Nhiều yêu cầu cùng hết hạn chỉ gọi API một lần. */
export function refreshSession(): Promise<string | null> {
  refreshing ??= (async () => {
    const tokens = readTokens();
    if (!tokens) return null;
    const res = await fetch(`${API_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (res.ok) {
      const next = (await res.json()) as Tokens;
      writeTokens(next);
      return next.accessToken;
    }
    // Chỉ đăng xuất khi server từ chối phiên; lỗi tạm thời (429, 5xx) thì giữ nguyên để thử lại sau.
    if (res.status === 401 || res.status === 403) {
      writeTokens(null);
      window.localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    return null;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}
