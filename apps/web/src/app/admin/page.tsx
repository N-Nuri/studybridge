"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import { AdminStats, BOOKING_STATUS_LABELS_VI, BookingStatus, formatVnd } from "@/lib/types";

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

const shortDay = (iso: string) => iso.slice(8) + "/" + iso.slice(5, 7);

export default function AdminDashboardPage() {
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && (!user || user.role !== "ADMIN")) router.replace("/dashboard");
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!accessToken || user?.role !== "ADMIN") return;
    apiFetch<AdminStats>("/api/admin/stats", { accessToken })
      .then(setStats)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Không tải được thống kê"));
  }, [accessToken, user?.role]);

  if (isLoading || user?.role !== "ADMIN") return null;

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Tổng quan hệ thống</h1>
        <Link href="/admin/users" className="text-sm font-medium text-slate-700 underline">
          Quản lý người dùng
        </Link>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {!stats && !error && <p className="text-slate-500">Đang tải...</p>}

      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Người dùng"
              value={String(stats.users.total)}
              hint={`${stats.users.byRole.STUDENT ?? 0} học viên · ${stats.users.byRole.TUTOR ?? 0} gia sư`}
            />
            <StatCard
              label="Lịch học"
              value={String(stats.bookings.total)}
              hint={(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"] as BookingStatus[])
                .map((s) => `${stats.bookings.byStatus[s] ?? 0} ${BOOKING_STATUS_LABELS_VI[s].toLowerCase()}`)
                .join(" · ")}
            />
            <StatCard
              label="Doanh thu"
              value={formatVnd(stats.revenue.paidAmount)}
              hint={`${stats.revenue.paidCount} giao dịch · đã hoàn ${formatVnd(stats.revenue.refundedAmount)}`}
            />
            <StatCard
              label="Đánh giá trung bình"
              value={stats.reviews.average === null ? "—" : `${stats.reviews.average.toString().replace(".", ",")} / 5`}
              hint={`${stats.reviews.count} lượt đánh giá`}
            />
          </div>

          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-700">Lịch đặt mới trong 14 ngày qua</h2>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.series} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={shortDay} fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip
                    labelFormatter={(d) => `Ngày ${shortDay(String(d))}`}
                    formatter={(v) => [v, "Lịch đặt"]}
                  />
                  <Bar dataKey="bookings" fill="#0f172a" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-700">Doanh thu 14 ngày qua (theo ngày thanh toán)</h2>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.series} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={shortDay} fontSize={11} />
                  <YAxis tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} fontSize={11} />
                  <Tooltip
                    labelFormatter={(d) => `Ngày ${shortDay(String(d))}`}
                    formatter={(v) => [formatVnd(Number(v)), "Doanh thu"]}
                  />
                  <Bar dataKey="revenue" fill="#047857" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
