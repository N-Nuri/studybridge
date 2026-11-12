"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/browser";

/** Bật Sentry phía trình duyệt khi có NEXT_PUBLIC_SENTRY_DSN; không có thì không làm gì. */
export function SentryInit() {
  useEffect(() => {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (dsn) Sentry.init({ dsn, tracesSampleRate: 0 });
  }, []);
  return null;
}
