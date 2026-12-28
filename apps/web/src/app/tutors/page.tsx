"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { Subject, TutorProfile, formatVnd } from "@/lib/types";
import { RatingBadge } from "@/components/Stars";

export default function TutorSearchPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subjectId, setSubjectId] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minRating, setMinRating] = useState("");

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>("/api/subjects").then((res) => setSubjects(res.subjects));
  }, []);

  async function search() {
    setIsLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (subjectId) params.set("subjectId", subjectId);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minRating) params.set("minRating", minRating);

    try {
      const res = await apiFetch<{ tutors: TutorProfile[] }>(`/api/tutors?${params.toString()}`);
      setTutors(res.tutors);
    } catch {
      setError("Không tải được danh sách gia sư");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Tìm gia sư</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
      >
        <div>
          <label htmlFor="search-subject" className="block text-xs font-medium text-slate-500">Môn học</label>
          <select id="search-subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">Tất cả</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="search-min-price" className="block text-xs font-medium text-slate-500">Giá từ (đ/giờ)</label>
          <input id="search-min-price"
            type="number"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="mt-1 w-32 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="search-max-price" className="block text-xs font-medium text-slate-500">Đến</label>
          <input id="search-max-price"
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="mt-1 w-32 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="search-min-rating" className="block text-xs font-medium text-slate-500">Điểm tối thiểu</label>
          <select id="search-min-rating"
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">Tất cả</option>
            <option value="4.5">Từ 4,5 sao</option>
            <option value="4">Từ 4 sao</option>
            <option value="3">Từ 3 sao</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
        >
          Tìm kiếm
        </button>
      </form>

      {isLoading && <p className="text-slate-500">Đang tải...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!isLoading && !error && tutors.length === 0 && (
        <p className="text-slate-500">Không tìm thấy gia sư phù hợp.</p>
      )}

      <ul className="space-y-3">
        {tutors.map((tutor) => (
          <li key={tutor.id}>
            <Link
              href={`/tutors/${tutor.id}`}
              className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400"
            >
              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-slate-900">{tutor.user.fullName}</span>
                <span className="text-sm text-slate-600">{formatVnd(tutor.hourlyRate)}/giờ</span>
              </div>
              <div className="mt-0.5">
                <RatingBadge summary={tutor.rating} />
              </div>
              {tutor.bio && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{tutor.bio}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tutor.tutorSubjects.map(({ subject }) => (
                  <span
                    key={subject.id}
                    className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                  >
                    {subject.name}
                  </span>
                ))}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
