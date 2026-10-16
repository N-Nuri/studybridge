"use client";

import { useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatVnd } from "@/lib/types";

export function PayButton({ bookingId, amountHint }: { bookingId: string; amountHint?: string }) {
  const { accessToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ paymentUrl: string }>(`/api/bookings/${bookingId}/pay`, {
        method: "POST",
        accessToken,
      });
      window.location.href = res.paymentUrl;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không tạo được link thanh toán");
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        onClick={pay}
        disabled={busy}
        className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
      >
        {busy ? "Đang chuyển tới VNPay..." : `Thanh toán${amountHint ? ` ${formatVnd(amountHint)}` : ""}`}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
