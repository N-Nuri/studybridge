export type Subject = {
  id: string;
  name: string;
  description: string | null;
};

export type TutorProfile = {
  id: string;
  bio: string | null;
  hourlyRate: string;
  createdAt: string;
  user: { id: string; fullName: string };
  tutorSubjects: { subject: Subject }[];
};

export function formatVnd(amount: string | number): string {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    Number(amount)
  );
}
