"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import { Subject, TutorProfile } from "@/lib/types";

export default function TutorProfilePage() {
  const { user, accessToken, isLoading } = useAuth();
  const router = useRouter();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [bio, setBio] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && (!user || user.role !== "TUTOR")) {
      router.replace("/dashboard");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>("/api/subjects").then((res) => setSubjects(res.subjects));
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<{ profile: TutorProfile }>("/api/tutors/me", { accessToken })
      .then((res) => {
        setBio(res.profile.bio ?? "");
        setHourlyRate(res.profile.hourlyRate);
        setSelectedSubjectIds(res.profile.tutorSubjects.map((ts) => ts.subject.id));
      })
      .catch(() => {
        // Chưa tạo hồ sơ lần nào — giữ form trống, đây là trạng thái bình thường.
      });
  }, [accessToken]);

  function toggleSubject(id: string) {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setStatus("saving");
    setError(null);
    try {
      await apiFetch("/api/tutors/me", {
        method: "PUT",
        accessToken,
        body: JSON.stringify({
          bio: bio || undefined,
          hourlyRate: Number(hourlyRate),
          subjectIds: selectedSubjectIds,
        }),
      });
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setError(err instanceof ApiError ? err.message : "Lưu hồ sơ thất bại");
    }
  }

  if (isLoading || !user || user.role !== "TUTOR") return null;

  return (
    <div className="max-w-lg space-y-6">
      <h1 className="text-2xl font-bold">Hồ sơ gia sư</h1>
      <p className="text-sm text-slate-500">
        Học viên sẽ thấy thông tin này khi tìm kiếm và xem chi tiết hồ sơ của bạn.
      </p>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="profile-bio" className="block text-sm font-medium text-slate-700">Giới thiệu bản thân</label>
          <textarea id="profile-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            placeholder="Kinh nghiệm dạy, thế mạnh, phong cách giảng dạy..."
          />
        </div>

        <div>
          <label htmlFor="profile-rate" className="block text-sm font-medium text-slate-700">Giá mỗi giờ (đ)</label>
          <input id="profile-rate"
            type="number"
            required
            min={10000}
            max={10000000}
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Môn dạy</label>
          <div className="mt-2 flex flex-wrap gap-3">
            {subjects.map((s) => (
              <label key={s.id} className="flex items-center gap-1.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={selectedSubjectIds.includes(s.id)}
                  onChange={() => toggleSubject(s.id)}
                />
                {s.name}
              </label>
            ))}
          </div>
        </div>

        {status === "error" && <p className="text-sm text-red-600">{error}</p>}
        {status === "saved" && <p className="text-sm text-green-700">Đã lưu hồ sơ.</p>}

        <button
          type="submit"
          disabled={status === "saving" || selectedSubjectIds.length === 0}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {status === "saving" ? "Đang lưu..." : "Lưu hồ sơ"}
        </button>
      </form>
    </div>
  );
}
