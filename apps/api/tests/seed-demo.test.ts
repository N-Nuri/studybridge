import "dotenv/config";
import bcrypt from "bcryptjs";
import { seedDemo } from "../prisma/seed-demo";
import { prisma } from "../src/lib/prisma";

// Dữ liệu demo đã có thì seed chỉ cần vài tài khoản demo là đủ để kiểm việc đồng bộ mật khẩu.
const OLD = "old-password-1";
const NEW = "new-password-2";
const outsider = `outsider-${Date.now()}@test.local`;
const accounts = [
  { email: "minhanh@studybridge.demo", role: "TUTOR" as const }, // dấu hiệu "đã có dữ liệu demo"
  { email: "hocvien1@studybridge.demo", role: "STUDENT" as const },
  { email: outsider, role: "STUDENT" as const },
];
const createdIds: string[] = [];

const passwordIs = async (email: string, password: string) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return bcrypt.compare(password, user.passwordHash);
};

beforeAll(async () => {
  const passwordHash = await bcrypt.hash(OLD, 4);
  for (const a of accounts) {
    const user = await prisma.user.create({ data: { ...a, fullName: "Seed test", passwordHash } });
    createdIds.push(user.id);
  }
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: createdIds } } });
  await prisma.$disconnect();
});

describe("seedDemo when demo data already exists", () => {
  it("moves the demo accounts to the current DEMO_PASSWORD and leaves other accounts alone", async () => {
    await seedDemo(NEW);

    expect(await passwordIs("minhanh@studybridge.demo", NEW)).toBe(true);
    expect(await passwordIs("hocvien1@studybridge.demo", NEW)).toBe(true);
    expect(await passwordIs(outsider, OLD)).toBe(true);
  });

  it("keeps the passwords when DEMO_PASSWORD is shorter than 8 characters", async () => {
    await seedDemo("short");

    expect(await passwordIs("hocvien1@studybridge.demo", NEW)).toBe(true);
  });
});
