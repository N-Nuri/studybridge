import type { NextFunction, Request, Response } from "express";
import * as Sentry from "@sentry/node";
import { ZodError } from "zod";
import { AppError } from "../lib/AppError";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "ValidationError",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.name, message: err.message });
  }

  // express.json() ném lỗi kèm status 4xx khi body sai (JSON hỏng, quá lớn...): đó là lỗi của client
  const parser = err as { type?: unknown; status?: unknown } | null;
  if (typeof parser?.type === "string" && typeof parser.status === "number" && parser.status < 500) {
    return res.status(parser.status).json({ error: "BadRequest", message: "Invalid request body" });
  }

  // Chỉ lỗi bất ngờ (5xx) mới gửi lên Sentry; lỗi nghiệp vụ 4xx ở trên là bình thường. Nếu chưa gọi Sentry.init thì lệnh này không làm gì.
  Sentry.captureException(err);
  console.error(err);
  return res.status(500).json({ error: "InternalServerError", message: "Something went wrong" });
}
