"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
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
import { ChatBox } from "@/components/ChatBox";
import { PayButton } from "@/components/PayButton";
import { InvoiceButton } from "@/components/InvoiceButton";

// Kết quả do backend gắn vào URL sau khi VNPay chuyển người dùng quay lại.
function PaymentBanner() {
  const result = useSearchParams().get("payment");
  if (result === "success") {
    return <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">Thanh toán thành công.</p>;
  }
  if (result === "refunded") {
    return (
      <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-700">
        Lịch học này đã bị huỷ nên số tiền vừa thanh toán được hoàn lại.
      </p>
    );
  }
  if (result === "failed") {
    return (
      <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">
        Thanh toán chưa thành công. Bạn có thể bấm “Thanh toán” để thử lại.
      </p>
    );
  }
  return null;
}

export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<{ bookings: Booking[] }>("/api/bookings/me", { accessToken })
      .then((res) => {
        const found = res.bookings.find((b) => b.id === params.id) ?? null;
        setBooking(found);
        setLoadError(found ? null : "Không tìm thấy lịch học này.");
      })
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Không tải được lịch học"));
  }, [accessToken, params.id]);

  if (isLoading || !user) return null;
  if (loadError) {
    return (
      <div className="space-y-3">
        <p className="text-red-600">{loadError}</p>
        <Link href="/bookings" className="text-sm text-slate-500 hover:text-slate-900">
          ← Quay lại Lịch của tôi
        </Link>
      </div>
    );
  }
  if (!booking) return <p className="text-slate-500">Đang tải...</p>;

  return (
    <div className="space-y-6">
      <Link href="/bookings" className="text-sm text-slate-500 hover:text-slate-900">
        ← Quay lại Lịch của tôi
      </Link>

      <Suspense fallback={null}>
        <PaymentBanner />
      </Suspense>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-semibold text-slate-900">{booking.subject.name}</p>
            <p className="text-sm text-slate-500">
              {user.role === "STUDENT"
                ? `Gia sư: ${booking.tutorProfile.user.fullName}`
                : `Học viên: ${booking.student.fullName}`}
            </p>
            <p className="text-sm text-slate-500">
              {formatVnDateTime(booking.startTime)} – {formatVnDateTime(booking.endTime)}
            </p>
            <p className="text-sm text-slate-500">{formatVnd(bookingRate(booking))}/giờ</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              {BOOKING_STATUS_LABELS_VI[booking.status]}
            </span>
            {booking.payment && booking.payment.status !== "PENDING" && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700">
                {PAYMENT_STATUS_LABELS_VI[booking.payment.status]}
              </span>
            )}
          </div>
        </div>
        {user.role === "STUDENT" && canPay(booking) && (
          <div className="mt-3">
            <PayButton bookingId={booking.id} amountHint={String(bookingPriceVnd(booking))} />
          </div>
        )}
        {booking.payment && booking.payment.status !== "PENDING" && (
          <div className="mt-3">
            <InvoiceButton bookingId={booking.id} />
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Nhắn tin</h2>
        <ChatBox bookingId={booking.id} />
      </div>
    </div>
  );
}
