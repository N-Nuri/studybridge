import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import {
  cancelBookingHandler,
  completeBookingHandler,
  confirmBookingHandler,
  createBookingHandler,
  listMyBookingsHandler,
} from "./booking.controller";
import { listMessagesHandler, sendMessageHandler } from "./message.controller";
import { createPaymentLinkHandler, invoiceHandler } from "../payments/payment.controller";
import { createReviewHandler } from "../reviews/review.controller";

export const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.post("/", authorize("STUDENT"), asyncHandler(createBookingHandler));
bookingRouter.get("/me", asyncHandler(listMyBookingsHandler));
bookingRouter.patch("/:id/confirm", authorize("TUTOR"), asyncHandler(confirmBookingHandler));
bookingRouter.patch("/:id/complete", authorize("TUTOR"), asyncHandler(completeBookingHandler));
// Huỷ lịch không giới hạn theo role ở middleware — cả student lẫn tutor liên quan đều
// được huỷ, quyền sở hữu cụ thể được service kiểm tra (xem cancelBooking).
bookingRouter.patch("/:id/cancel", asyncHandler(cancelBookingHandler));

bookingRouter.post("/:id/pay", authorize("STUDENT"), asyncHandler(createPaymentLinkHandler));
bookingRouter.get("/:id/invoice", asyncHandler(invoiceHandler));
bookingRouter.post("/:id/review", authorize("STUDENT"), asyncHandler(createReviewHandler));

bookingRouter.get("/:id/messages", asyncHandler(listMessagesHandler));
bookingRouter.post("/:id/messages", asyncHandler(sendMessageHandler));
