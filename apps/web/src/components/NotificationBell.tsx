"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { getSocket } from "@/lib/socket";
import { LiveNotification } from "@/lib/types";

const MAX_KEPT = 20;

export function NotificationBell() {
  const { accessToken } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<LiveNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    const socket = getSocket(accessToken);

    function onNotification(payload: LiveNotification) {
      setItems((prev) => [payload, ...prev].slice(0, MAX_KEPT));
      setUnread((n) => n + 1);
    }

    socket.on("notification:new", onNotification);
    return () => {
      socket.off("notification:new", onNotification);
    };
  }, [accessToken]);

  function toggle() {
    setOpen((v) => !v);
    if (!open) setUnread(0);
  }

  if (!accessToken) return null;

  return (
    <div className="sm:relative">
      <button
        type="button"
        onClick={toggle}
        className="relative text-slate-700 hover:text-slate-900"
        aria-label="Thông báo"
      >
        🔔
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute inset-x-4 top-full z-10 whitespace-normal rounded-md border border-slate-200 bg-white shadow-lg sm:inset-x-auto sm:right-0 sm:mt-2 sm:w-72">
          {items.length === 0 ? (
            <p className="p-3 text-sm text-slate-400">Chưa có thông báo nào.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map((n, i) => (
                <li key={i} className="border-b border-slate-100 last:border-0">
                  <button
                    onClick={() => {
                      setOpen(false);
                      router.push(`/bookings/${n.bookingId}`);
                    }}
                    className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {n.message}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
