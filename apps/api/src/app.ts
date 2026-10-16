import cors from "cors";
import express from "express";
import { errorHandler } from "./middleware/errorHandler";
import { authRouter } from "./modules/auth/auth.routes";
import { subjectRouter } from "./modules/subjects/subject.routes";
import { tutorRouter } from "./modules/tutors/tutor.routes";
import { availabilityRouter } from "./modules/availability/availability.routes";
import { bookingRouter } from "./modules/bookings/booking.routes";
import { paymentRouter } from "./modules/payments/payment.routes";

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", authRouter);
  app.use("/api/subjects", subjectRouter);
  app.use("/api/tutors", tutorRouter);
  app.use("/api/tutors", availabilityRouter);
  app.use("/api/bookings", bookingRouter);
  app.use("/api/payments", paymentRouter);

  app.use(errorHandler);

  return app;
}
