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

export type AvailabilitySlot = {
  id: string;
  tutorProfileId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

export type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export type Booking = {
  id: string;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  createdAt: string;
  subject: Subject;
  student: { id: string; fullName: string };
  tutorProfile: { id: string; hourlyRate: string; user: { id: string; fullName: string } };
};

export const DAY_LABELS_VI = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
];

export type ChatMessage = {
  id: string;
  bookingId: string;
  senderId: string;
  content: string;
  sentAt: string;
  sender: { id: string; fullName: string };
};

export type LiveNotification = {
  type: "booking:created" | "booking:confirmed" | "booking:cancelled" | "booking:completed" | "message:new";
  message: string;
  bookingId: string;
};

export const BOOKING_STATUS_LABELS_VI: Record<BookingStatus, string> = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã huỷ",
};
