"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { apiFetch } from "./api";
import { disconnectSocket } from "./socket";
import { readTokens, writeTokens, SESSION_EXPIRED_EVENT, Tokens } from "./session";

export type Role = "STUDENT" | "TUTOR" | "ADMIN";
export const ROLE_LABELS: Record<Role, string> = { STUDENT: "Học viên", TUTOR: "Gia sư", ADMIN: "Quản trị" };

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
};

type AuthContextValue = {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  register: (input: { email: string; password: string; fullName: string; role: "STUDENT" | "TUTOR" }) => Promise<void>;
  login: (input: { email: string; password: string }) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const tokens = readTokens();
    if (!tokens) {
      setIsLoading(false);
      return;
    }
    apiFetch<{ user: { userId: string; role: Role } }>("/api/auth/me", {
      accessToken: tokens.accessToken,
    })
      // Token cũ có thể vừa được gia hạn ngay trong lần gọi này
      .then(() => setAccessToken(readTokens()?.accessToken ?? tokens.accessToken))
      .catch(() => {
        // Token hết hạn hoặc tài khoản bị khoá: xoá cả user đã cache, không chỉ token,
        // nếu không giao diện vẫn hiển thị như đang đăng nhập.
        writeTokens(null);
        window.localStorage.removeItem("studybridge_user");
        setUser(null);
      })
      .finally(() => setIsLoading(false));

    const cachedUser = window.localStorage.getItem("studybridge_user");
    if (cachedUser) setUser(JSON.parse(cachedUser));
  }, []);

  useEffect(() => {
    function onExpired() {
      setUser(null);
      setAccessToken(null);
      disconnectSocket();
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  async function register(input: { email: string; password: string; fullName: string; role: "STUDENT" | "TUTOR" }) {
    const result = await apiFetch<{ user: AuthUser; accessToken: string; refreshToken: string }>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(input) }
    );
    writeTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken });
    window.localStorage.setItem("studybridge_user", JSON.stringify(result.user));
    setUser(result.user);
    setAccessToken(result.accessToken);
  }

  async function login(input: { email: string; password: string }) {
    const result = await apiFetch<{ user: AuthUser; accessToken: string; refreshToken: string }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify(input) }
    );
    writeTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken });
    window.localStorage.setItem("studybridge_user", JSON.stringify(result.user));
    setUser(result.user);
    setAccessToken(result.accessToken);
  }

  function logout() {
    writeTokens(null);
    window.localStorage.removeItem("studybridge_user");
    setUser(null);
    setAccessToken(null);
    disconnectSocket();
  }

  return (
    <AuthContext.Provider value={{ user, accessToken, isLoading, register, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
