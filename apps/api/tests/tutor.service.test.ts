import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import * as tutorService from "../src/modules/tutors/tutor.service";

const testEmail = "test.tutor@studybridge.dev";
let userId: string;
let mathSubjectId: string;
let physicsSubjectId: string;

describe("tutor.service", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: testEmail } });

    const passwordHash = await bcrypt.hash("password123", 10);
    const user = await prisma.user.create({
      data: { email: testEmail, passwordHash, fullName: "Test Tutor", role: "TUTOR" },
    });
    userId = user.id;

    const math = await prisma.subject.upsert({
      where: { name: "Toán học" },
      update: {},
      create: { name: "Toán học" },
    });
    const physics = await prisma.subject.upsert({
      where: { name: "Vật lý" },
      update: {},
      create: { name: "Vật lý" },
    });
    mathSubjectId = math.id;
    physicsSubjectId = physics.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: testEmail } });
    await prisma.$disconnect();
  });

  it("creates a tutor profile with subjects", async () => {
    const profile = await tutorService.upsertMyProfile(userId, {
      bio: "5 năm kinh nghiệm dạy Toán",
      hourlyRate: 150000,
      subjectIds: [mathSubjectId],
    });

    expect(profile.hourlyRate.toString()).toBe("150000");
    expect(profile.tutorSubjects).toHaveLength(1);
    expect(profile.tutorSubjects[0].subject.name).toBe("Toán học");
  });

  it("updates subjects when called again (replaces, not appends)", async () => {
    const profile = await tutorService.upsertMyProfile(userId, {
      bio: "Cập nhật",
      hourlyRate: 200000,
      subjectIds: [physicsSubjectId],
    });

    expect(profile.tutorSubjects).toHaveLength(1);
    expect(profile.tutorSubjects[0].subject.name).toBe("Vật lý");
  });

  it("finds the tutor when searching by subject", async () => {
    const results = await tutorService.searchTutors({ subjectId: physicsSubjectId });
    expect(results.some((t) => t.user.id === userId)).toBe(true);
  });

  it("excludes the tutor when price filter does not match", async () => {
    const results = await tutorService.searchTutors({ minPrice: 500000 });
    expect(results.some((t) => t.user.id === userId)).toBe(false);
  });
});
