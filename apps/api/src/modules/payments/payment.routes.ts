import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { vnpayIpnHandler, vnpayReturnHandler } from "./payment.controller";

// Hai endpoint này do VNPay / trình duyệt gọi, không mang JWT — bảo vệ bằng chữ ký HMAC thay cho authenticate().
export const paymentRouter = Router();

paymentRouter.get("/vnpay/return", asyncHandler(vnpayReturnHandler));
paymentRouter.get("/vnpay/ipn", asyncHandler(vnpayIpnHandler));
