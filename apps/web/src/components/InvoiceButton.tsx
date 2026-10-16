"use client";

import { useState } from "react";
import { ApiError, downloadFile } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export function InvoiceButton({ bookingId }: { bookingId: string }) {
  const { accessToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    try {
      await downloadFile(`/api/bookings/${bookingId}/invoice`, accessToken, `hoa-don-${bookingId.slice(0, 8)}.pdf`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không tải được hóa đơn");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        onClick={download}
        disabled={busy}
        className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        {busy ? "Đang tải..." : "Tải hóa đơn"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
