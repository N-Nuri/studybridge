export type Subject = {
  id: string;
  name: string;
  description: string | null;
};

export type RatingSummary = { average: number | null; count: number };

export type TutorProfile = {
  id: string;
  bio: string | null;
  hourlyRate: string;
  createdAt: string;
  user: { id: string; fullName: string };
  tutorSubjects: { subject: Subject }[];
  rating: RatingSummary;
};

export type Review = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  student: { id: string; fullName: string };
};

export type AdminStats = {
  users: { total: number; byRole: Record<string, number> };
  bookings: { total: number; byStatus: Record<string, number> };
  revenue: { paidAmount: number; paidCount: number; refundedAmount: number; refundedCount: number };
  reviews: RatingSummary;
  series: { day: string; bookings: number; revenue: number }[];
};

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  role: "STUDENT" | "TUTOR" | "ADMIN";
  isActive: boolean;
  createdAt: string;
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

export type PaymentStatus = "PENDING" | "PAID" | "REFUNDED";

export const PAYMENT_STATUS_LABELS_VI: Record<PaymentStatus, string> = {
  PENDING: "Chưa thanh toán",
  PAID: "Đã thanh toán",
  REFUNDED: "Đã hoàn tiền",
};

export type Booking = {
  id: string;
  payment: { status: PaymentStatus; amount: string } | null;
  review: { rating: number } | null;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  createdAt: string;
  /** Giá mỗi giờ chốt lúc đặt */
  hourlyRate: string | null;
  subject: Subject;
  student: { id: string; fullName: string };
  tutorProfile: { id: string; hourlyRate: string; user: { id: string; fullName: string } };
};

/** Cùng công thức với backend (giá giờ x số giờ, làm tròn) — chỉ để hiển thị, số tiền thật do server tính. */
export function bookingRate(b: Booking): string {
  return b.hourlyRate ?? b.tutorProfile.hourlyRate;
}

export function bookingPriceVnd(b: Booking): number {
  const hours = (new Date(b.endTime).getTime() - new Date(b.startTime).getTime()) / 3_600_000;
  return Math.round(Number(bookingRate(b)) * hours);
}

/** Trả được sau khi gia sư xác nhận, kể cả khi buổi đã được đánh dấu hoàn thành. */
export function canPay(b: Booking): boolean {
  return (b.status === "CONFIRMED" || b.status === "COMPLETED") && (b.payment?.status ?? "PENDING") === "PENDING";
}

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
  type:
    | "booking:created"
    | "booking:confirmed"
    | "booking:cancelled"
    | "booking:completed"
    | "message:new"
    | "payment:paid"
    | "payment:refunded"
    | "review:new";
  message: string;
  bookingId: string;
};

export const BOOKING_STATUS_LABELS_VI: Record<BookingStatus, string> = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã huỷ",
};
