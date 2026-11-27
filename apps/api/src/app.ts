import cors from "cors";
import express from "express";
import helmet from "helmet";
import { getWebOrigins, isProduction, isRateLimitEnabled } from "./lib/config";
import { authRateLimiter } from "./middleware/rateLimit";
import { errorHandler } from "./middleware/errorHandler";
import { authRouter } from "./modules/auth/auth.routes";
import { subjectRouter } from "./modules/subjects/subject.routes";
import { tutorRouter } from "./modules/tutors/tutor.routes";
import { availabilityRouter } from "./modules/availability/availability.routes";
import { bookingRouter } from "./modules/bookings/booking.routes";
import { paymentRouter } from "./modules/payments/payment.routes";
import { adminRouter } from "./modules/admin/admin.routes";

export function createApp() {
  const app = express();

  // Sau reverse proxy (Render...) IP thật của client nằm trong X-Forwarded-For; tin đúng 1 lớp proxy,
  // nếu không mọi người dùng chung 1 IP và bị rate limit lẫn nhau
  if (isProduction()) app.set("trust proxy", 1);

  app.use(helmet());
  app.use(cors({ origin: getWebOrigins() }));
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  if (isRateLimitEnabled()) app.use("/api/auth", authRateLimiter());
  app.use("/api/auth", authRouter);
  app.use("/api/subjects", subjectRouter);
  app.use("/api/tutors", tutorRouter);
  app.use("/api/tutors", availabilityRouter);
  app.use("/api/bookings", bookingRouter);
  app.use("/api/payments", paymentRouter);
  app.use("/api/admin", adminRouter);

  app.use(errorHandler);

  return app;
}
