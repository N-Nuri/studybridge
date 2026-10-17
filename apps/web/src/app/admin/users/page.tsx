"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import { AdminUser } from "@/lib/types";

const PAGE_SIZE = 10;
const ROLE_LABELS: Record<AdminUser["role"], string> = { STUDENT: "Học viên", TUTOR: "Gia sư", ADMIN: "Quản trị" };

type Page = { users: AdminUser[]; total: number; page: number; pageSize: number };
type LockResult = { cancelledBookings: number; failedBookings: { bookingId: string; reason: string }[] };

export default function AdminUsersPage() {
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<Page | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && (!user || user.role !== "ADMIN")) router.replace("/dashboard");
  }, [isLoading, user, router]);

  const load = useCallback(
    async (nextPage: number, query: string, roleFilter: string) => {
      if (!accessToken) return;
      const params = new URLSearchParams({ page: String(nextPage), pageSize: String(PAGE_SIZE) });
      if (query) params.set("q", query);
      if (roleFilter) params.set("role", roleFilter);
      try {
        setData(await apiFetch<Page>(`/api/admin/users?${params}`, { accessToken }));
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Không tải được danh sách");
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (user?.role === "ADMIN") load(page, q, role);
    // q chỉ áp dụng khi bấm "Tìm" (submit), không tải lại theo từng ký tự gõ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, page, role, user?.role]);

  async function toggleActive(target: AdminUser) {
    if (!accessToken) return;
    const locking = target.isActive;
    if (locking && !window.confirm(`Khoá tài khoản ${target.fullName}? Các lịch học đang chờ hoặc đã xác nhận của họ sẽ bị huỷ (lịch đã thanh toán sẽ được hoàn tiền).`)) {
      return;
    }
    try {
      const res = await apiFetch<LockResult>(`/api/admin/users/${target.id}/active`, {
        method: "PATCH",
        accessToken,
        body: JSON.stringify({ isActive: !locking }),
      });
      setNotice(
        locking
          ? `Đã khoá ${target.fullName}. Huỷ ${res.cancelledBookings} lịch${
              res.failedBookings.length ? `, ${res.failedBookings.length} lịch không huỷ được (${res.failedBookings[0].reason})` : ""
            }.`
          : `Đã mở khoá ${target.fullName}.`
      );
      await load(page, q, role);
    } catch (err) {
      setNotice(null);
      setError(err instanceof ApiError ? err.message : "Thao tác thất bại");
    }
  }

  if (isLoading || user?.role !== "ADMIN") return null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Người dùng</h1>
        <Link href="/admin" className="text-sm text-slate-500 hover:text-slate-900">
          ← Tổng quan
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page === 1) load(1, q, role);
          else setPage(1);
        }}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
      >
        <div className="flex-1">
          <label className="block text-xs font-medium text-slate-500">Tìm theo tên hoặc email</label>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500">Vai trò</label>
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">Tất cả</option>
            <option value="STUDENT">Học viên</option>
            <option value="TUTOR">Gia sư</option>
            <option value="ADMIN">Quản trị</option>
          </select>
        </div>
        <button type="submit" className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700">
          Tìm
        </button>
      </form>

      {notice && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">Họ tên</th>
              <th className="px-4 py-2 font-medium">Email</th>
              <th className="px-4 py-2 font-medium">Vai trò</th>
              <th className="px-4 py-2 font-medium">Trạng thái</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2 font-medium text-slate-800">{u.fullName}</td>
                <td className="px-4 py-2 text-slate-600">{u.email}</td>
                <td className="px-4 py-2 text-slate-600">{ROLE_LABELS[u.role]}</td>
                <td className="px-4 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      u.isActive ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                    }`}
                  >
                    {u.isActive ? "Hoạt động" : "Đã khoá"}
                  </span>
                </td>
                <td className="px-4 py-2 text-right">
                  {u.role !== "ADMIN" && (
                    <button
                      onClick={() => toggleActive(u)}
                      className={`rounded-md border px-3 py-1 text-xs font-medium ${
                        u.isActive ? "border-red-200 text-red-600 hover:bg-red-50" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {u.isActive ? "Khoá" : "Mở khoá"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {data && data.users.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                  Không có người dùng phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>
            {data.total} người dùng · trang {data.page}/{totalPages}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => p - 1)}
              disabled={page <= 1}
              className="rounded-md border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Trước
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= totalPages}
              className="rounded-md border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
