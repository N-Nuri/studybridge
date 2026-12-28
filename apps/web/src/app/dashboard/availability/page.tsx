"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import { AvailabilitySlot, DAY_LABELS_VI } from "@/lib/types";

export default function AvailabilityPage() {
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState("18:00");
  const [endTime, setEndTime] = useState("20:00");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && (!user || user.role !== "TUTOR")) {
      router.replace("/dashboard");
    }
  }, [isLoading, user, router]);

  async function loadSlots(token: string) {
    const res = await apiFetch<{ slots: AvailabilitySlot[] }>("/api/tutors/me/availability", {
      accessToken: token,
    });
    setSlots(res.slots);
  }

  useEffect(() => {
    if (accessToken) loadSlots(accessToken);
  }, [accessToken]);

  async function addSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setError(null);
    try {
      await apiFetch("/api/tutors/me/availability", {
        method: "POST",
        accessToken,
        body: JSON.stringify({ dayOfWeek, startTime, endTime }),
      });
      await loadSlots(accessToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thêm được khung giờ");
    }
  }

  async function removeSlot(id: string) {
    if (!accessToken) return;
    await apiFetch(`/api/tutors/me/availability/${id}`, { method: "DELETE", accessToken });
    await loadSlots(accessToken);
  }

  if (isLoading || !user || user.role !== "TUTOR") return null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Giờ rảnh của tôi</h1>
      <p className="text-sm text-slate-500">
        Đây là các khung giờ lặp lại hàng tuần — học viên chỉ đặt lịch được trong những khung này.
      </p>

      <form onSubmit={addSlot} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <label htmlFor="slot-day" className="block text-xs font-medium text-slate-500">Thứ</label>
          <select id="slot-day"
            value={dayOfWeek}
            onChange={(e) => setDayOfWeek(Number(e.target.value))}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            {DAY_LABELS_VI.map((label, i) => (
              <option key={i} value={i}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="slot-start" className="block text-xs font-medium text-slate-500">Từ</label>
          <input id="slot-start"
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="slot-end" className="block text-xs font-medium text-slate-500">Đến</label>
          <input id="slot-end"
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
        >
          Thêm
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <ul className="space-y-2">
        {slots.map((slot) => (
          <li
            key={slot.id}
            className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-2"
          >
            <span className="text-sm text-slate-700">
              {DAY_LABELS_VI[slot.dayOfWeek]} · {slot.startTime}–{slot.endTime}
            </span>
            <button
              onClick={() => removeSlot(slot.id)}
              className="text-sm text-red-600 hover:underline"
            >
              Xoá
            </button>
          </li>
        ))}
        {slots.length === 0 && <p className="text-sm text-slate-400">Chưa có khung giờ nào.</p>}
      </ul>
    </div>
  );
}
