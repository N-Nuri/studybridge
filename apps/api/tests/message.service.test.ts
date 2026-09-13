import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import * as messageService from "../src/modules/bookings/message.service";
import { AppError } from "../src/lib/AppError";

const tutorEmail = "test.msg.tutor@studybridge.dev";
const studentEmail = "test.msg.student@studybridge.dev";
const strangerEmail = "test.msg.stranger@studybridge.dev";

let tutorUserId: string;
let studentUserId: string;
let strangerUserId: string;
let tutorProfileId: string;
let bookingId: string;

describe("message.service", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [tutorEmail, studentEmail, strangerEmail] } },
    });
    const passwordHash = await bcrypt.hash("password123", 10);

    const tutorUser = await prisma.user.create({
      data: { email: tutorEmail, passwordHash, fullName: "Msg Tutor", role: "TUTOR" },
    });
    const studentUser = await prisma.user.create({
      data: { email: studentEmail, passwordHash, fullName: "Msg Student", role: "STUDENT" },
    });
    const strangerUser = await prisma.user.create({
      data: { email: strangerEmail, passwordHash, fullName: "Msg Stranger", role: "STUDENT" },
    });
    tutorUserId = tutorUser.id;
    studentUserId = studentUser.id;
    strangerUserId = strangerUser.id;

    const subject = await prisma.subject.upsert({
      where: { name: "Toán học" },
      update: {},
      create: { name: "Toán học" },
    });

    const profile = await prisma.tutorProfile.create({
      data: { userId: tutorUserId, hourlyRate: 100000 },
    });
    tutorProfileId = profile.id;

    const booking = await prisma.booking.create({
      data: {
        studentId: studentUserId,
        tutorProfileId,
        subjectId: subject.id,
        startTime: new Date("2030-01-07T11:00:00.000Z"),
        endTime: new Date("2030-01-07T12:00:00.000Z"),
      },
    });
    bookingId = booking.id;
  });

  afterAll(async () => {
    await prisma.message.deleteMany({ where: { bookingId } });
    await prisma.booking.deleteMany({ where: { id: bookingId } });
    await prisma.tutorProfile.deleteMany({ where: { id: tutorProfileId } });
    await prisma.user.deleteMany({
      where: { email: { in: [tutorEmail, studentEmail, strangerEmail] } },
    });
    await prisma.$disconnect();
  });

  it("lets the student send a message and the tutor read it", async () => {
    const message = await messageService.sendMessage(studentUserId, bookingId, {
      content: "Chào thầy, em muốn hỏi trước buổi học ạ",
    });
    expect(message.senderId).toBe(studentUserId);

    const messages = await messageService.listMessages(tutorUserId, bookingId);
    expect(messages).toHaveLength(1);
    expect(messages[0].content).toBe("Chào thầy, em muốn hỏi trước buổi học ạ");
  });

  it("lets the tutor reply", async () => {
    await messageService.sendMessage(tutorUserId, bookingId, { content: "Chào em, cứ hỏi nhé" });
    const messages = await messageService.listMessages(studentUserId, bookingId);
    expect(messages).toHaveLength(2);
    expect(messages[1].sender.fullName).toBe("Msg Tutor");
  });

  it("blocks someone who is not part of the booking", async () => {
    await expect(
      messageService.sendMessage(strangerUserId, bookingId, { content: "xin chào" })
    ).rejects.toThrow(AppError);
    await expect(messageService.listMessages(strangerUserId, bookingId)).rejects.toThrow(AppError);
  });
});
