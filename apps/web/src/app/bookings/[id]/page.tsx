"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api";
import { Booking, BOOKING_STATUS_LABELS_VI, formatVnd } from "@/lib/types";
import { formatVnDateTime } from "@/lib/schedule";
import { ChatBox } from "@/components/ChatBox";

export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<{ bookings: Booking[] }>("/api/bookings/me", { accessToken }).then((res) => {
      setBooking(res.bookings.find((b) => b.id === params.id) ?? null);
    });
  }, [accessToken, params.id]);

  if (isLoading || !user) return null;
  if (!booking) return <p className="text-slate-500">Đang tải...</p>;

  return (
    <div className="space-y-6">
      <Link href="/bookings" className="text-sm text-slate-500 hover:text-slate-900">
        ← Quay lại Lịch của tôi
      </Link>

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
            <p className="text-sm text-slate-500">{formatVnd(booking.tutorProfile.hourlyRate)}/giờ</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {BOOKING_STATUS_LABELS_VI[booking.status]}
          </span>
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Nhắn tin</h2>
        <ChatBox bookingId={booking.id} />
      </div>
    </div>
  );
}
