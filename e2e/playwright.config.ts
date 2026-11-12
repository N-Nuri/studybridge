import { defineConfig } from "@playwright/test";
import path from "path";
import dotenv from "dotenv";

// Dùng chung .env của API để lấy ADMIN_EMAIL / ADMIN_PASSWORD (trên CI các biến này được set sẵn).
dotenv.config({ path: path.join(__dirname, "..", "apps", "api", ".env") });

const isCI = !!process.env.CI;
const root = path.join(__dirname, "..");

export default defineConfig({
  testDir: "./tests",
  // Các test dùng chung 1 database và 1 server thật: chạy tuần tự cho dễ đoán.
  workers: 1,
  retries: isCI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    // Dùng trình duyệt có sẵn trong máy (Edge trên Windows, Chrome trên CI) thay vì tải Chromium riêng.
    channel: process.env.E2E_BROWSER ?? (isCI ? "chrome" : "msedge"),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: isCI ? "npm run start -w apps/api" : "npm run dev -w apps/api",
      cwd: root,
      url: "http://localhost:4000/health",
      // dotenv ở trên nạp PORT=4000 vào process.env; đặt lại tường minh để web không thừa hưởng cổng của API
      env: { PORT: "4000" },
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
    {
      command: isCI ? "npm run start -w apps/web" : "npm run dev -w apps/web",
      cwd: root,
      url: "http://localhost:3000",
      env: { PORT: "3000", NEXT_PUBLIC_API_URL: "http://localhost:4000" },
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
