import "dotenv/config";
import { createServer } from "http";
import { createApp } from "./app";
import { createSocketServer } from "./realtime/socketServer";

const port = process.env.PORT ? Number(process.env.PORT) : 4000;
const app = createApp();

// Dùng http.createServer thay vì app.listen() trực tiếp, vì Socket.io cần
// gắn vào cùng 1 HTTP server với Express để chia sẻ chung cổng kết nối.
const httpServer = createServer(app);
createSocketServer(httpServer);

httpServer.listen(port, () => {
  console.log(`StudyBridge API listening on http://localhost:${port}`);
});
