"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type Role } from "@/lib/auth-context";

const ROLE_LABELS: Record<Role, string> = { STUDENT: "Học viên", TUTOR: "Gia sư", ADMIN: "Quản trị viên" };

export default function DashboardPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return <p className="text-slate-500">Đang tải...</p>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Xin chào, {user.fullName}</h1>
      <dl className="grid grid-cols-[100px_minmax(0,1fr)] gap-y-2 break-words text-sm">
        <dt className="text-slate-500">Email</dt>
        <dd>{user.email}</dd>
        <dt className="text-slate-500">Vai trò</dt>
        <dd>{ROLE_LABELS[user.role]}</dd>
      </dl>
    </div>
  );
}
