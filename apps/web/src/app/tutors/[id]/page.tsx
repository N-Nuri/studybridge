"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { apiFetch, ApiError } from "@/lib/api";
import { TutorProfile, formatVnd } from "@/lib/types";
import { TutorBookingPanel } from "@/components/TutorBookingPanel";

export default function TutorDetailPage() {
  const params = useParams<{ id: string }>();
  const [tutor, setTutor] = useState<TutorProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ tutor: TutorProfile }>(`/api/tutors/${params.id}`)
      .then((res) => setTutor(res.tutor))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Không tải được hồ sơ"))
      .finally(() => setIsLoading(false));
  }, [params.id]);

  if (isLoading) return <p className="text-slate-500">Đang tải...</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  if (!tutor) return null;

  return (
    <div className="space-y-6">
      <Link href="/tutors" className="text-sm text-slate-500 hover:text-slate-900">
        ← Quay lại danh sách
      </Link>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-baseline justify-between">
          <h1 className="text-2xl font-bold text-slate-900">{tutor.user.fullName}</h1>
          <span className="text-lg font-semibold text-slate-900">
            {formatVnd(tutor.hourlyRate)}
            <span className="text-sm font-normal text-slate-500">/giờ</span>
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {tutor.tutorSubjects.map(({ subject }) => (
            <span
              key={subject.id}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
            >
              {subject.name}
            </span>
          ))}
        </div>

        {tutor.bio && <p className="mt-4 text-sm text-slate-700">{tutor.bio}</p>}

        <div className="mt-6 border-t border-slate-100 pt-4">
          <TutorBookingPanel
            tutorProfileId={tutor.id}
            subjects={tutor.tutorSubjects.map((ts) => ts.subject)}
          />
        </div>
      </div>
    </div>
  );
}
