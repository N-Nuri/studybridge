"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { getSocket } from "@/lib/socket";
import { ChatMessage } from "@/lib/types";

const TYPING_STOP_DELAY_MS = 2000;

export function ChatBox({ bookingId }: { bookingId: string }) {
  const { user, accessToken } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [otherTyping, setOtherTyping] = useState(false);
  const [joined, setJoined] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<{ messages: ChatMessage[] }>(`/api/bookings/${bookingId}/messages`, { accessToken }).then(
      (res) => setMessages(res.messages)
    );
  }, [bookingId, accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    const socket = getSocket(accessToken);

    const join = () => socket.emit("chat:join", { bookingId }, (res: { ok: boolean }) => setJoined(res.ok));
    join();
    // Sau khi mất mạng hoặc server khởi động lại, kết nối mới chưa ở trong phòng nào
    socket.on("connect", join);

    function onMessage({ message }: { message: ChatMessage }) {
      if (message.bookingId !== bookingId) return;
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    }

    function onTyping({ userId, isTyping }: { userId: string; isTyping: boolean }) {
      if (userId === user?.id) return;
      setOtherTyping(isTyping);
    }

    socket.on("chat:message", onMessage);
    socket.on("chat:typing", onTyping);

    return () => {
      socket.emit("chat:leave", { bookingId });
      socket.off("connect", join);
      socket.off("chat:message", onMessage);
      socket.off("chat:typing", onTyping);
    };
  }, [bookingId, accessToken, user?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function handleInputChange(value: string) {
    setInput(value);
    if (!accessToken) return;
    const socket = getSocket(accessToken);
    socket.emit("chat:typing", { bookingId, isTyping: true });
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      socket.emit("chat:typing", { bookingId, isTyping: false });
    }, TYPING_STOP_DELAY_MS);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !input.trim()) return;
    const content = input.trim();
    setInput("");
    setSendError(null);
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/bookings/${bookingId}/messages`, {
        method: "POST",
        accessToken,
        body: JSON.stringify({ content }),
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
    } catch (err) {
      // Trả lại nội dung để người dùng không phải gõ lại
      setInput(content);
      setSendError(err instanceof ApiError ? err.message : "Không gửi được tin nhắn");
    }
  }

  return (
    <div className="flex h-96 flex-col rounded-lg border border-slate-200 bg-white">
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[75%] rounded-lg px-3 py-1.5 text-sm ${
              m.senderId === user?.id ? "ml-auto bg-slate-900 text-white" : "bg-slate-100 text-slate-800"
            }`}
          >
            {m.senderId !== user?.id && (
              <p className="text-xs font-medium opacity-70">{m.sender.fullName}</p>
            )}
            <p>{m.content}</p>
          </div>
        ))}
        {messages.length === 0 && (
          <p className="text-center text-sm text-slate-400">Chưa có tin nhắn nào.</p>
        )}
        {otherTyping && <p className="text-xs italic text-slate-400">Đang nhập...</p>}
        <div ref={bottomRef} />
      </div>
      {sendError && <p className="px-3 pb-1 text-xs text-red-600">{sendError}</p>}

      <form onSubmit={send} className="flex gap-2 border-t border-slate-100 p-2">
        <input
          value={input}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={joined ? "Nhắn tin..." : "Đang kết nối..."}
          disabled={!joined}
          className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!joined || !input.trim()}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          Gửi
        </button>
      </form>
    </div>
  );
}
