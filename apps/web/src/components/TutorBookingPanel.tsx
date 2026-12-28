"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { AvailabilitySlot, Subject, DAY_LABELS_VI } from "@/lib/types";
import {
  durationOptionsMinutes,
  nextOccurrences,
  startTimeOptions,
  toHHMM,
  toMinutes,
  toVnIso,
} from "@/lib/schedule";

export function TutorBookingPanel({
  tutorProfileId,
  subjects,
}: {
  tutorProfileId: string;
  subjects: Subject[];
}) {
  const { user, accessToken } = useAuth();
  const router = useRouter();
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [openSlotId, setOpenSlotId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ slots: AvailabilitySlot[] }>(`/api/tutors/${tutorProfileId}/availability`).then(
      (res) => setSlots(res.slots)
    );
  }, [tutorProfileId]);

  if (slots.length === 0) {
    return <p className="text-sm text-slate-500">Gia sư chưa đăng ký khung giờ rảnh nào.</p>;
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-700">Khung giờ rảnh</h2>
      <ul className="space-y-2">
        {slots.map((slot) => (
          <li key={slot.id} className="rounded-md border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-700">
                {DAY_LABELS_VI[slot.dayOfWeek]} · {slot.startTime}–{slot.endTime}
              </span>
              {user ? (
                user.role === "STUDENT" ? (
                  <button
                    type="button"
                    onClick={() => setOpenSlotId(openSlotId === slot.id ? null : slot.id)}
                    className="text-sm font-medium text-slate-900 underline"
                  >
                    {openSlotId === slot.id ? "Đóng" : "Đặt lịch"}
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Chỉ học viên mới đặt được lịch</span>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="text-sm font-medium text-slate-900 underline"
                >
                  Đăng nhập để đặt lịch
                </button>
              )}
            </div>

            {openSlotId === slot.id && accessToken && (
              <SlotBookingForm
                tutorProfileId={tutorProfileId}
                slot={slot}
                subjects={subjects}
                accessToken={accessToken}
                onDone={() => setOpenSlotId(null)}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SlotBookingForm({
  tutorProfileId,
  slot,
  subjects,
  accessToken,
  onDone,
}: {
  tutorProfileId: string;
  slot: AvailabilitySlot;
  subjects: Subject[];
  accessToken: string;
  onDone: () => void;
}) {
  const dates = nextOccurrences(slot.dayOfWeek, 4);
  const startOptions = startTimeOptions(slot.startTime, slot.endTime);

  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [date, setDate] = useState(dates[0]);
  const [startTime, setStartTime] = useState(startOptions[0] ?? slot.startTime);
  const durationOptions = durationOptionsMinutes(startTime, slot.endTime);
  const [duration, setDuration] = useState(durationOptions[0] ?? 30);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  // Đổi giờ bắt đầu có thể làm thời lượng đang chọn không còn hợp lệ
  // (vd chọn giờ sát cuối khung rảnh) — tự chọn lại giá trị hợp lệ đầu tiên.
  useEffect(() => {
    if (!durationOptions.includes(duration)) {
      setDuration(durationOptions[0] ?? 30);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startTime]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setMessage(null);
    try {
      const endTime = toHHMM(toMinutes(startTime) + duration);
      await apiFetch("/api/bookings", {
        method: "POST",
        accessToken,
        body: JSON.stringify({
          tutorProfileId,
          subjectId,
          startTime: toVnIso(date, startTime),
          endTime: toVnIso(date, endTime),
        }),
      });
      setStatus("success");
      setMessage("Đã gửi yêu cầu đặt lịch — chờ gia sư xác nhận. Xem ở mục “Lịch của tôi”.");
      setTimeout(onDone, 2000);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof ApiError ? err.message : "Đặt lịch thất bại");
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-slate-100 pt-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="booking-subject" className="block text-xs font-medium text-slate-500">Môn học</label>
          <select id="booking-subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="booking-date" className="block text-xs font-medium text-slate-500">Ngày</label>
          <select id="booking-date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {dates.map((d) => (
              <option key={d} value={d}>
                {d.split("-").reverse().join("/")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="booking-start" className="block text-xs font-medium text-slate-500">Giờ bắt đầu</label>
          <select id="booking-start"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {startOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="booking-duration" className="block text-xs font-medium text-slate-500">Thời lượng</label>
          <select id="booking-duration"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          >
            {durationOptions.map((d) => (
              <option key={d} value={d}>
                {d} phút
              </option>
            ))}
          </select>
        </div>
      </div>

      {message && (
        <p className={status === "error" ? "text-sm text-red-600" : "text-sm text-green-700"}>
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={status === "submitting" || status === "success"}
        className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {status === "submitting" ? "Đang gửi..." : "Xác nhận đặt lịch"}
      </button>
    </form>
  );
}
