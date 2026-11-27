import "dotenv/config";
import request from "supertest";
import { createApp } from "../src/app";
import { getJwtSecrets, getWebOrigins, isRateLimitEnabled } from "../src/lib/config";
import { prisma } from "../src/lib/prisma";

const strongA = "a".repeat(40);
const strongB = "b".repeat(40);
const prod = (extra: Record<string, string> = {}) => ({ NODE_ENV: "production", ...extra });

describe("security config", () => {
  it("uses dev fallbacks for JWT secrets outside production", () => {
    expect(getJwtSecrets({})).toEqual({ access: "dev-access-secret", refresh: "dev-refresh-secret" });
  });

  const badSecrets: [string, Record<string, string>, RegExp][] = [
    ["missing", {}, /required/],
    ["placeholder", { JWT_ACCESS_SECRET: "change-me", JWT_REFRESH_SECRET: strongB }, /placeholder/],
    ["a dev value", { JWT_ACCESS_SECRET: "dev-access-secret-change-in-production", JWT_REFRESH_SECRET: strongB }, /placeholder/],
    ["too short", { JWT_ACCESS_SECRET: "short", JWT_REFRESH_SECRET: strongB }, /at least 32/],
    ["identical", { JWT_ACCESS_SECRET: strongA, JWT_REFRESH_SECRET: strongA }, /different/],
  ];
  it.each(badSecrets)("refuses to start in production when JWT secrets are %s", (_label, env, message) => {
    expect(() => getJwtSecrets(prod(env))).toThrow(message);
  });

  it("accepts strong secrets in production", () => {
    expect(getJwtSecrets(prod({ JWT_ACCESS_SECRET: strongA, JWT_REFRESH_SECRET: strongB }))).toEqual({
      access: strongA,
      refresh: strongB,
    });
  });

  it("parses WEB_ORIGIN lists and rejects '*' or a missing value in production", () => {
    expect(getWebOrigins({ WEB_ORIGIN: "https://a.example/, https://b.example" })).toEqual([
      "https://a.example",
      "https://b.example",
    ]);
    expect(getWebOrigins({})).toEqual(["http://localhost:3000"]);
    expect(() => getWebOrigins(prod())).toThrow(/required/);
    expect(() => getWebOrigins({ WEB_ORIGIN: "*" })).toThrow(/explicit/);
  });

  it("enables rate limiting in production or on request only", () => {
    expect(isRateLimitEnabled({})).toBe(false);
    expect(isRateLimitEnabled(prod())).toBe(true);
    expect(isRateLimitEnabled({ RATE_LIMIT: "on" })).toBe(true);
  });
});

describe("security middleware", () => {
  const savedOrigin = process.env.WEB_ORIGIN;
  const savedRateLimit = process.env.RATE_LIMIT;
  const okEmail = "test.sec.ok@studybridge.dev";

  beforeEach(() => {
    process.env.WEB_ORIGIN = "http://localhost:3000";
    delete process.env.RATE_LIMIT;
  });

  afterAll(async () => {
    if (savedOrigin === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = savedOrigin;
    if (savedRateLimit === undefined) delete process.env.RATE_LIMIT;
    else process.env.RATE_LIMIT = savedRateLimit;
    await prisma.user.deleteMany({ where: { email: okEmail } });
    await prisma.$disconnect();
  });

  const badLogin = (app: ReturnType<typeof createApp>) =>
    request(app).post("/api/auth/login").send({ email: "nobody.sec@studybridge.dev", password: "wrong-password" });

  it("sends CORS headers only to the configured web origin", async () => {
    const app = createApp();
    const allowed = await request(app).get("/health").set("Origin", "http://localhost:3000");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    const other = await request(app).get("/health").set("Origin", "https://evil.example");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("sets helmet headers and hides x-powered-by", async () => {
    const res = await request(createApp()).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toBeDefined();
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("answers 400, not 500, to a malformed JSON body", async () => {
    const res = await request(createApp())
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid request body");
  });

  it("blocks the 11th failed login with 429", async () => {
    process.env.RATE_LIMIT = "on";
    const app = createApp();
    for (let i = 1; i <= 10; i++) {
      expect((await badLogin(app)).status).toBe(401);
    }
    const blocked = await badLogin(app);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("TooManyRequests");
  });

  it("does not count successful logins against the limit", async () => {
    process.env.RATE_LIMIT = "on";
    await prisma.user.deleteMany({ where: { email: okEmail } });
    const app = createApp();
    const body = { email: okEmail, password: "Correct-Pass-1" };
    await request(app).post("/api/auth/register").send({ ...body, fullName: "Sec Test", role: "STUDENT" }).expect(201);
    for (let i = 1; i <= 12; i++) {
      expect((await request(app).post("/api/auth/login").send(body)).status).toBe(200);
    }
  });

  it("does not rate limit when disabled", async () => {
    const app = createApp();
    for (let i = 1; i <= 12; i++) {
      expect((await badLogin(app)).status).toBe(401);
    }
  });
});
