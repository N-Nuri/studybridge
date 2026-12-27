import { readTokens, refreshSession } from "./session";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Gọi API kèm token mới nhất; token hết hạn (401) thì gia hạn rồi gọi lại đúng một lần. */
async function authorizedFetch(path: string, accessToken: string | undefined, init: RequestInit): Promise<Response> {
  const send = (token?: string) =>
    fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  if (!accessToken) return send();

  // Component giữ token từ lúc đăng nhập; bản đã gia hạn nằm trong localStorage.
  const res = await send(readTokens()?.accessToken ?? accessToken);
  if (res.status !== 401) return res;
  const renewed = await refreshSession();
  return renewed ? send(renewed) : res;
}

/** Tải file (PDF...) từ endpoint cần đăng nhập: thẻ <a href> không gửi kèm được header Authorization. */
export async function downloadFile(path: string, accessToken: string, filename: string): Promise<void> {
  const res = await authorizedFetch(path, accessToken, {});
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.message ?? "Không tải được file");
  }
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

type ApiFetchOptions = RequestInit & { accessToken?: string };

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { accessToken, headers, ...rest } = options;

  const res = await authorizedFetch(path, accessToken, {
    ...rest,
    headers: { "Content-Type": "application/json", ...headers },
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const message = data?.details?.[0]?.message ?? data?.message ?? "Đã có lỗi xảy ra";
    throw new ApiError(res.status, message);
  }

  return data as T;
}
