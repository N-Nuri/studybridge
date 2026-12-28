"use client";

import Link from "next/link";
import { ROLE_LABELS, useAuth } from "@/lib/auth-context";
import { NotificationBell } from "./NotificationBell";

export function NavBar() {
  const { user, logout, isLoading } = useAuth();

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="relative mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-4">
        <Link href="/" className="text-lg font-semibold text-slate-900">
          StudyBridge
        </Link>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 whitespace-nowrap text-sm">
          <Link href="/tutors" className="text-slate-700 hover:text-slate-900">
            Tìm gia sư
          </Link>
          {isLoading ? null : user ? (
            <>
              <span className="max-w-[14rem] truncate text-slate-500">
                {user.fullName} · {ROLE_LABELS[user.role]}
              </span>
              {user.role === "ADMIN" ? (
                <Link href="/admin" className="text-slate-700 hover:text-slate-900">
                  Quản trị
                </Link>
              ) : (
                <Link href="/bookings" className="text-slate-700 hover:text-slate-900">
                  Lịch của tôi
                </Link>
              )}
              {user.role === "TUTOR" && (
                <>
                  <Link href="/dashboard/profile" className="text-slate-700 hover:text-slate-900">
                    Hồ sơ gia sư
                  </Link>
                  <Link href="/dashboard/availability" className="text-slate-700 hover:text-slate-900">
                    Giờ rảnh
                  </Link>
                </>
              )}
              <Link href="/dashboard" className="text-slate-700 hover:text-slate-900">
                Bảng điều khiển
              </Link>
              <NotificationBell />
              <button
                onClick={logout}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-700"
              >
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-slate-700 hover:text-slate-900">
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-700"
              >
                Đăng ký
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
