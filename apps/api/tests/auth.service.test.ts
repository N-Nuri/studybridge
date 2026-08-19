import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import * as authService from "../src/modules/auth/auth.service";
import { AppError } from "../src/lib/AppError";

const testEmail = "test.student@studybridge.dev";

describe("auth.service", () => {
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: testEmail } });
    await prisma.$disconnect();
  });

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: testEmail } });
  });

  it("registers a new user and returns tokens", async () => {
    const result = await authService.register({
      email: testEmail,
      password: "password123",
      fullName: "Test Student",
      role: "STUDENT",
    });

    expect(result.user.email).toBe(testEmail);
    expect(result.accessToken).toEqual(expect.any(String));
    expect(result.refreshToken).toEqual(expect.any(String));
  });

  it("rejects registering the same email twice", async () => {
    await expect(
      authService.register({
        email: testEmail,
        password: "password123",
        fullName: "Duplicate",
        role: "STUDENT",
      })
    ).rejects.toThrow(AppError);
  });

  it("logs in with correct credentials", async () => {
    const result = await authService.login({ email: testEmail, password: "password123" });
    expect(result.user.email).toBe(testEmail);
  });

  it("rejects login with wrong password", async () => {
    await expect(
      authService.login({ email: testEmail, password: "wrong-password" })
    ).rejects.toThrow(AppError);
  });
});
