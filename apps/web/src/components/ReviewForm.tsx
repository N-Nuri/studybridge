"use client";

import { useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export function ReviewForm({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const { accessToken } = useAuth();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || rating === 0) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/bookings/${bookingId}/review`, {
        method: "POST",
        accessToken,
        body: JSON.stringify({ rating, comment: comment || undefined }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không gửi được đánh giá");
      setBusy(false);
    }
  }

  const shown = hover || rating;

  return (
    <form onSubmit={submit} className="mt-3 w-full space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} sao`}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
            className={`text-2xl leading-none ${n <= shown ? "text-amber-500" : "text-slate-300"}`}
          >
            ★
          </button>
        ))}
        <span className="ml-2 text-xs text-slate-500">{rating ? `${rating} sao` : "Chọn số sao"}</span>
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={1000}
        rows={3}
        placeholder="Nhận xét về buổi học (không bắt buộc)"
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={busy || rating === 0}
        className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {busy ? "Đang gửi..." : "Gửi đánh giá"}
      </button>
    </form>
  );
}
