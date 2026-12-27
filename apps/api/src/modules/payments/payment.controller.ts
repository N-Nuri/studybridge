import { getWebOrigins } from "../../lib/config";
import type { Request, Response } from "express";
import * as paymentService from "./payment.service";
import { getInvoicePdf } from "./invoice.service";

function clientIp(req: Request): string {
  const ip = (req.ip ?? "").replace("::ffff:", "");
  // VNPay yêu cầu vnp_IpAddr dài tối thiểu 7 ký tự; "::1" (localhost IPv6) quá ngắn.
  return ip.length >= 7 ? ip : "127.0.0.1";
}

export async function createPaymentLinkHandler(req: Request, res: Response) {
  const result = await paymentService.createPaymentLink(req.user!.userId, req.params.id, clientIp(req));
  res.status(200).json(result);
}

export async function invoiceHandler(req: Request, res: Response) {
  const { filename, pdf } = await getInvoicePdf(req.user!.userId, req.params.id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
  res.status(200).send(pdf);
}

export async function vnpayIpnHandler(req: Request, res: Response) {
  res.status(200).json(await paymentService.handleIpn(req.query));
}

export async function vnpayReturnHandler(req: Request, res: Response) {
  // WEB_ORIGIN có thể liệt kê nhiều origin; origin đầu tiên là trang chính để chuyển hướng về
  const web = getWebOrigins()[0];
  // Trên máy local VNPay không gọi được IPN (không có URL công khai), nên Return URL cũng áp dụng
  // kết quả đã kiểm tra chữ ký — idempotent nên không xung đột với IPN khi deploy thật.
  const outcome = await paymentService.applyVnpayResult(req.query);

  if (outcome.kind === "applied" || outcome.kind === "already-processed") {
    const state = outcome.kind === "applied" && outcome.refunded ? "refunded" : outcome.success ? "success" : "failed";
    return res.redirect(`${web}/bookings/${outcome.bookingId}?payment=${state}`);
  }
  res.redirect(`${web}/bookings?payment=invalid`);
}
