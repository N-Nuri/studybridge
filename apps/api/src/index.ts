import "dotenv/config";
import * as Sentry from "@sentry/node";
import { createServer } from "http";
import { createApp } from "./app";
import { createSocketServer } from "./realtime/socketServer";

// Bật Sentry khi có SENTRY_DSN; không có thì bỏ qua (dev/test không cần).
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: 0,
  });
}

const port = process.env.PORT ? Number(process.env.PORT) : 4000;
const app = createApp();

// Dùng http.createServer thay vì app.listen() trực tiếp, vì Socket.io cần
// gắn vào cùng 1 HTTP server với Express để chia sẻ chung cổng kết nối.
const httpServer = createServer(app);
createSocketServer(httpServer);

httpServer.listen(port, () => {
  console.log(`StudyBridge API listening on http://localhost:${port}`);
});
