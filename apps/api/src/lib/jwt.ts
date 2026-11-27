import jwt from "jsonwebtoken";
import { getJwtSecrets } from "./config";

// Đọc ngay lúc nạp module: ở production, secret thiếu/yếu làm API dừng lúc khởi động
const { access: ACCESS_SECRET, refresh: REFRESH_SECRET } = getJwtSecrets();

const ACCESS_TOKEN_TTL = "15m";
const REFRESH_TOKEN_TTL = "7d";

export type TokenPayload = {
  userId: string;
  role: "STUDENT" | "TUTOR" | "ADMIN";
};

export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export function signRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_TTL });
}

export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, ACCESS_SECRET) as TokenPayload;
}

export function verifyRefreshToken(token: string): TokenPayload {
  return jwt.verify(token, REFRESH_SECRET) as TokenPayload;
}
