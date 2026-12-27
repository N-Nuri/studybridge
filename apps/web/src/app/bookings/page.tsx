"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import {
  Booking,
  BOOKING_STATUS_LABELS_VI,
  PAYMENT_STATUS_LABELS_VI,
  bookingPriceVnd,
  bookingRate,
  canPay,
  formatVnd,
} from "@/lib/types";
import { formatVnDateTime } from "@/lib/schedule";
import { PayButton } from "@/components/PayButton";
import { InvoiceButton } from "@/components/InvoiceButton";
import { ReviewForm } from "@/components/ReviewForm";
import { Stars } from "@/components/Stars";

const STATUS_STYLES: Record<Booking["status"], string> = {
  PENDING: "bg-amber-100 text-amber-700",
  CONFIRMED: "bg-blue-100 text-blue-700",
  COMPLETED: "bg-green-100 text-green-700",
  CANCELLED: "bg-slate-100 text-slate-500",
};

export default function MyBookingsPage() {
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  async function load(token: string) {
    const res = await apiFetch<{ bookings: Booking[] }>("/api/bookings/me", { accessToken: token });
    setBookings(res.bookings);
    setLoaded(true);
  }

  useEffect(() => {
    if (!accessToken) return;
    load(accessToken).catch((err) => setActionError(err instanceof ApiError ? err.message : "Không tải được lịch học"));
  }, [accessToken]);

  async function runAction(bookingId: string, action: "confirm" | "complete" | "cancel") {
    if (!accessToken) return;
    setActionError(null);
    try {
      await apiFetch(`/api/bookings/${bookingId}/${action}`, { method: "PATCH", accessToken });
      await load(accessToken);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Thao tác thất bại");
    }
  }

  if (isLoading || !user) return null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Lịch của tôi</h1>
      {actionError && <p className="text-sm text-red-600">{actionError}</p>}

      {loaded && bookings.length === 0 && <p className="text-sm text-slate-500">Chưa có lịch đặt nào.</p>}

      <ul className="space-y-3">
        {bookings.map((b) => (
          <li key={b.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-slate-900">{b.subject.name}</p>
                <p className="text-sm text-slate-500">
                  {user.role === "STUDENT" ? `Gia sư: ${b.tutorProfile.user.fullName}` : `Học viên: ${b.student.fullName}`}
                </p>
                <p className="text-sm text-slate-500">
                  {formatVnDateTime(b.startTime)} – {formatVnDateTime(b.endTime)}
                </p>
                <p className="text-sm text-slate-500">{formatVnd(bookingRate(b))}/giờ</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[b.status]}`}>
                  {BOOKING_STATUS_LABELS_VI[b.status]}
                </span>
                {b.payment && b.payment.status !== "PENDING" && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700">
                    {PAYMENT_STATUS_LABELS_VI[b.payment.status]}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link
                href={`/bookings/${b.id}`}
                className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Nhắn tin
              </Link>
              {user.role === "STUDENT" && canPay(b) && (
                <PayButton bookingId={b.id} amountHint={String(bookingPriceVnd(b))} />
              )}
              {b.payment && b.payment.status !== "PENDING" && <InvoiceButton bookingId={b.id} />}
              {user.role === "TUTOR" && b.status === "PENDING" && (
                <button
                  onClick={() => runAction(b.id, "confirm")}
                  className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
                >
                  Xác nhận
                </button>
              )}
              {user.role === "TUTOR" && b.status === "CONFIRMED" && new Date(b.endTime) <= new Date() && (
                <button
                  onClick={() => runAction(b.id, "complete")}
                  className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
                >
                  Đánh dấu hoàn thành
                </button>
              )}
              {/* Học viên không tự huỷ được buổi đã xác nhận và đã bắt đầu */}
              {(b.status === "PENDING" ||
                (b.status === "CONFIRMED" && (user.role === "TUTOR" || new Date(b.startTime) > new Date()))) && (
                <button
                  onClick={() => runAction(b.id, "cancel")}
                  className="rounded-md border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Huỷ
                </button>
              )}
              {user.role === "STUDENT" && b.status === "COMPLETED" && !b.review && (
                <button
                  onClick={() => setReviewingId(reviewingId === b.id ? null : b.id)}
                  className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
                >
                  Đánh giá
                </button>
              )}
              {b.review && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  {user.role === "STUDENT" ? "Bạn đã đánh giá" : "Học viên đánh giá"} <Stars value={b.review.rating} />
                </span>
              )}
            </div>
            {reviewingId === b.id && (
              <ReviewForm
                bookingId={b.id}
                onDone={() => {
                  setReviewingId(null);
                  if (accessToken) load(accessToken);
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
