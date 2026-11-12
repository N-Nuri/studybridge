"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/browser";

/** Màn hình lỗi chung của App Router: báo lỗi lên Sentry (nếu bật) và cho người dùng thử lại. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="space-y-4 text-center">
      <h1 className="text-2xl font-bold">Đã có lỗi xảy ra</h1>
      <p className="text-sm text-slate-500">Lỗi đã được ghi lại. Bạn có thể thử tải lại trang.</p>
      <button
        onClick={reset}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        Thử lại
      </button>
    </div>
  );
}
