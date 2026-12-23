import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import * as availabilityService from "../src/modules/availability/availability.service";
import { AppError } from "../src/lib/AppError";

const tutorEmail = "test.avail.tutor@studybridge.dev";
const otherTutorEmail = "test.avail.other@studybridge.dev";
let tutorUserId: string;
let otherTutorUserId: string;

describe("availability.service", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [tutorEmail, otherTutorEmail] } } });
    const passwordHash = await bcrypt.hash("password123", 10);

    const tutor = await prisma.user.create({
      data: { email: tutorEmail, passwordHash, fullName: "Avail Tutor", role: "TUTOR" },
    });
    tutorUserId = tutor.id;
    await prisma.tutorProfile.create({ data: { userId: tutorUserId, hourlyRate: 100000 } });

    const otherTutor = await prisma.user.create({
      data: { email: otherTutorEmail, passwordHash, fullName: "Other Tutor", role: "TUTOR" },
    });
    otherTutorUserId = otherTutor.id;
    await prisma.tutorProfile.create({ data: { userId: otherTutorUserId, hourlyRate: 100000 } });
  });

  afterAll(async () => {
    await prisma.tutorProfile.deleteMany({ where: { userId: { in: [tutorUserId, otherTutorUserId] } } });
    await prisma.user.deleteMany({ where: { email: { in: [tutorEmail, otherTutorEmail] } } });
    await prisma.$disconnect();
  });

  it("creates and lists a slot for the owning tutor", async () => {
    await availabilityService.createForMe(tutorUserId, {
      dayOfWeek: 2,
      startTime: "09:00",
      endTime: "11:00",
    });
    const slots = await availabilityService.listMine(tutorUserId);
    expect(slots).toHaveLength(1);
    expect(slots[0].startTime).toBe("09:00");
  });

  it("rejects a slot that overlaps one on the same day, but allows touching or other days", async () => {
    const add = (dayOfWeek: number, startTime: string, endTime: string) =>
      availabilityService.createForMe(otherTutorUserId, { dayOfWeek, startTime, endTime });
    await add(4, "18:00", "21:00");

    for (const [start, end] of [["18:00", "20:00"], ["17:00", "19:00"], ["20:00", "22:00"], ["17:00", "22:00"]]) {
      await expect(add(4, start, end)).rejects.toThrow("Khung giờ này trùng với khung đã có");
    }
    await add(4, "21:00", "22:00");
    await add(4, "16:00", "18:00");
    await add(5, "18:00", "21:00");
    expect(await availabilityService.listMine(otherTutorUserId)).toHaveLength(4);
  });

  it("prevents a tutor from deleting another tutor's slot", async () => {
    const slots = await availabilityService.listMine(tutorUserId);
    await expect(availabilityService.deleteMine(otherTutorUserId, slots[0].id)).rejects.toThrow(
      AppError
    );
  });

  it("lets the owning tutor delete their own slot", async () => {
    const slots = await availabilityService.listMine(tutorUserId);
    await availabilityService.deleteMine(tutorUserId, slots[0].id);
    const after = await availabilityService.listMine(tutorUserId);
    expect(after).toHaveLength(0);
  });
});
