import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import * as availabilityService from "../src/modules/availability/availability.service";
import * as bookingService from "../src/modules/bookings/booking.service";
import { AppError } from "../src/lib/AppError";

const tutorEmail = "test.booking.tutor@studybridge.dev";
const studentEmail = "test.booking.student@studybridge.dev";

let tutorUserId: string;
let studentUserId: string;
let tutorProfileId: string;
let subjectId: string;

// Chọn một ngày tương lai cố định, xa hôm nay, tránh việc bị chặn bởi rule
// "không đặt lịch trong quá khứ" dù test chạy ngày nào.
const FUTURE_DATE = "2030-06-10";
// Lấy dayOfWeek thật từ chính ngày này (giữa trưa giờ VN để chắc chắn không lệch ngày),
// thay vì đoán tay — tránh test tự sai nếu chọn nhầm ngày trong tuần.
const VN_DAY_OF_WEEK = new Date(`${FUTURE_DATE}T12:00:00+07:00`).getUTCDay();

function vnIso(hhmm: string) {
  return `${FUTURE_DATE}T${hhmm}:00+07:00`;
}

describe("booking.service", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [tutorEmail, studentEmail] } } });

    const passwordHash = await bcrypt.hash("password123", 10);
    const tutorUser = await prisma.user.create({
      data: { email: tutorEmail, passwordHash, fullName: "Booking Tutor", role: "TUTOR" },
    });
    const studentUser = await prisma.user.create({
      data: { email: studentEmail, passwordHash, fullName: "Booking Student", role: "STUDENT" },
    });
    tutorUserId = tutorUser.id;
    studentUserId = studentUser.id;

    const subject = await prisma.subject.upsert({
      where: { name: "Toán học" },
      update: {},
      create: { name: "Toán học" },
    });
    subjectId = subject.id;

    const profile = await prisma.tutorProfile.create({
      data: { userId: tutorUserId, hourlyRate: 100000 },
    });
    tutorProfileId = profile.id;
    await prisma.tutorSubject.create({ data: { tutorProfileId, subjectId } });

    // Giờ rảnh: đúng ngày FUTURE_DATE rơi vào, 18:00-21:00 giờ VN.
    await availabilityService.createForMe(tutorUserId, {
      dayOfWeek: VN_DAY_OF_WEEK,
      startTime: "18:00",
      endTime: "21:00",
    });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { tutorProfileId } });
    await prisma.availability.deleteMany({ where: { tutorProfileId } });
    await prisma.tutorSubject.deleteMany({ where: { tutorProfileId } });
    await prisma.tutorProfile.deleteMany({ where: { id: tutorProfileId } });
    await prisma.user.deleteMany({ where: { email: { in: [tutorEmail, studentEmail] } } });
    await prisma.$disconnect();
  });

  it("creates a booking inside the tutor's availability window", async () => {
    const booking = await bookingService.createBooking(studentUserId, {
      tutorProfileId,
      subjectId,
      startTime: vnIso("18:00"),
      endTime: vnIso("19:00"),
    });
    expect(booking.status).toBe("PENDING");
  });

  it("rejects a booking outside the availability window", async () => {
    await expect(
      bookingService.createBooking(studentUserId, {
        tutorProfileId,
        subjectId,
        startTime: vnIso("22:00"),
        endTime: vnIso("23:00"),
      })
    ).rejects.toThrow(AppError);
  });

  it("rejects an overlapping booking (conflict detection)", async () => {
    // 18:30-19:30 chồng lấn với booking 18:00-19:00 đã tạo ở test đầu.
    await expect(
      bookingService.createBooking(studentUserId, {
        tutorProfileId,
        subjectId,
        startTime: vnIso("18:30"),
        endTime: vnIso("19:30"),
      })
    ).rejects.toThrow(AppError);
  });

  it("allows a non-overlapping booking right after the first one", async () => {
    const booking = await bookingService.createBooking(studentUserId, {
      tutorProfileId,
      subjectId,
      startTime: vnIso("19:00"),
      endTime: vnIso("20:00"),
    });
    expect(booking.status).toBe("PENDING");
  });

  it("rejects completing a session that has not ended yet", async () => {
    const booking = await bookingService.createBooking(studentUserId, {
      tutorProfileId,
      subjectId,
      startTime: vnIso("20:00"),
      endTime: vnIso("21:00"),
    });
    await bookingService.confirmBooking(tutorUserId, booking.id);

    await expect(bookingService.completeBooking(tutorUserId, booking.id)).rejects.toThrow(
      "Chưa thể hoàn thành buổi học chưa kết thúc"
    );
  });

  it("lets the tutor confirm their own booking, then complete it", async () => {
    const bookings = await bookingService.listMyBookings(tutorUserId, "TUTOR");
    const pending = bookings.find((b) => b.status === "PENDING")!;

    const confirmed = await bookingService.confirmBooking(tutorUserId, pending.id);
    expect(confirmed.status).toBe("CONFIRMED");

    // Chỉ hoàn thành được buổi đã kết thúc: lùi buổi học về quá khứ.
    await prisma.booking.update({
      where: { id: pending.id },
      data: { startTime: new Date("2020-06-10T11:00:00Z"), endTime: new Date("2020-06-10T12:00:00Z") },
    });
    const completed = await bookingService.completeBooking(tutorUserId, pending.id);
    expect(completed.status).toBe("COMPLETED");
  });

  it("blocks a different tutor from confirming a booking that isn't theirs", async () => {
    const bookings = await bookingService.listMyBookings(studentUserId, "STUDENT");
    const anyBooking = bookings[0];
    await expect(bookingService.confirmBooking(studentUserId, anyBooking.id)).rejects.toThrow(AppError);
  });

  it("lets the student cancel their own pending booking", async () => {
    const bookings = await bookingService.listMyBookings(studentUserId, "STUDENT");
    const pending = bookings.find((b) => b.status === "PENDING")!;
    const cancelled = await bookingService.cancelBooking(studentUserId, pending.id);
    expect(cancelled.status).toBe("CANCELLED");
  });
});
