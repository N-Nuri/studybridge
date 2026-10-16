import crypto from "crypto";
import { AppError } from "./AppError";
import { formatVnTimestamp } from "./timezone";

export type VnpayConfig = {
  tmnCode: string;
  hashSecret: string;
  payUrl: string;
  apiUrl: string;
};

export function getVnpayConfig(): VnpayConfig {
  const { VNPAY_TMN_CODE, VNPAY_HASH_SECRET, VNPAY_PAY_URL, VNPAY_API_URL } = process.env;
  if (!VNPAY_TMN_CODE || !VNPAY_HASH_SECRET || !VNPAY_PAY_URL || !VNPAY_API_URL) {
    throw new AppError(500, "VNPay chưa được cấu hình trên server");
  }
  return {
    tmnCode: VNPAY_TMN_CODE,
    hashSecret: VNPAY_HASH_SECRET,
    payUrl: VNPAY_PAY_URL,
    apiUrl: VNPAY_API_URL,
  };
}

function hmacSha512(secret: string, data: string): string {
  return crypto.createHmac("sha512", secret).update(Buffer.from(data, "utf-8")).digest("hex");
}

// Quy ước mã hoá của VNPay: encodeURIComponent nhưng khoảng trắng là "+" chứ không phải "%20".
function encode(value: string): string {
  return encodeURIComponent(value).replace(/%20/g, "+");
}

function canonicalQuery(params: Record<string, string>): string {
  return Object.entries(params)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${encode(k)}=${encode(v)}`)
    .join("&");
}

export function signQuery(params: Record<string, string>, secret: string): string {
  const data = canonicalQuery(params);
  return `${data}&vnp_SecureHash=${hmacSha512(secret, data)}`;
}

/** Dùng cho cả Return URL lẫn IPN: tham số VNPay gửi về có chữ ký hợp lệ không. */
export function verifyVnpayQuery(query: Record<string, unknown>, secret: string): boolean {
  const received = query.vnp_SecureHash;
  if (typeof received !== "string") return false;

  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(query)) {
    if (k.startsWith("vnp_") && k !== "vnp_SecureHash" && k !== "vnp_SecureHashType" && typeof v === "string") {
      params[k] = v;
    }
  }

  const expected = Buffer.from(hmacSha512(secret, canonicalQuery(params)), "utf-8");
  const actual = Buffer.from(received.toLowerCase(), "utf-8");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export type PaymentUrlInput = {
  txnRef: string;
  amountVnd: number;
  orderInfo: string;
  returnUrl: string;
  ipAddr: string;
  now: Date;
  expiresInMinutes?: number;
};

export function buildPaymentUrl(cfg: VnpayConfig, input: PaymentUrlInput): string {
  const expire = new Date(input.now.getTime() + (input.expiresInMinutes ?? 15) * 60 * 1000);
  const query = signQuery(
    {
      vnp_Version: "2.1.0",
      vnp_Command: "pay",
      vnp_TmnCode: cfg.tmnCode,
      vnp_Amount: String(Math.round(input.amountVnd) * 100),
      vnp_CreateDate: formatVnTimestamp(input.now),
      vnp_CurrCode: "VND",
      vnp_IpAddr: input.ipAddr,
      vnp_Locale: "vn",
      vnp_OrderInfo: input.orderInfo,
      vnp_OrderType: "other",
      vnp_ReturnUrl: input.returnUrl,
      vnp_ExpireDate: formatVnTimestamp(expire),
      vnp_TxnRef: input.txnRef,
    },
    cfg.hashSecret
  );
  return `${cfg.payUrl}?${query}`;
}

export type RefundInput = {
  txnRef: string;
  amountVnd: number;
  transactionNo: string;
  transactionDate: string;
  createBy: string;
  orderInfo: string;
  ipAddr: string;
  now: Date;
};

export type RefundResult = { accepted: boolean; responseCode: string; transactionStatus: string; message: string };

const REFUND_REQUEST_FIELDS = [
  "vnp_RequestId", "vnp_Version", "vnp_Command", "vnp_TmnCode", "vnp_TransactionType", "vnp_TxnRef",
  "vnp_Amount", "vnp_TransactionNo", "vnp_TransactionDate", "vnp_CreateBy", "vnp_CreateDate",
  "vnp_IpAddr", "vnp_OrderInfo",
] as const;

const REFUND_RESPONSE_FIELDS = [
  "vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode", "vnp_TxnRef",
  "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo", "vnp_TransactionType",
  "vnp_TransactionStatus", "vnp_OrderInfo",
] as const;

function pipeJoin(fields: readonly string[], values: Record<string, unknown>): string {
  return fields.map((f) => (values[f] === undefined || values[f] === null ? "" : String(values[f]))).join("|");
}

export async function requestVnpayRefund(cfg: VnpayConfig, input: RefundInput): Promise<RefundResult> {
  const body: Record<string, string> = {
    vnp_RequestId: crypto.randomUUID().replace(/-/g, ""),
    vnp_Version: "2.1.0",
    vnp_Command: "refund",
    vnp_TmnCode: cfg.tmnCode,
    vnp_TransactionType: "02",
    vnp_TxnRef: input.txnRef,
    vnp_Amount: String(Math.round(input.amountVnd) * 100),
    vnp_TransactionNo: input.transactionNo,
    vnp_TransactionDate: input.transactionDate,
    vnp_CreateBy: input.createBy,
    vnp_CreateDate: formatVnTimestamp(input.now),
    vnp_IpAddr: input.ipAddr,
    vnp_OrderInfo: input.orderInfo,
  };
  body.vnp_SecureHash = hmacSha512(cfg.hashSecret, pipeJoin(REFUND_REQUEST_FIELDS, body));

  const res = await fetch(cfg.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new AppError(502, `VNPay trả về HTTP ${res.status} khi hoàn tiền`);
  }

  const data = (await res.json()) as Record<string, string>;
  const expected = hmacSha512(cfg.hashSecret, pipeJoin(REFUND_RESPONSE_FIELDS, data));
  if (data.vnp_SecureHash !== expected) {
    throw new AppError(502, "Phản hồi hoàn tiền từ VNPay có chữ ký không hợp lệ");
  }

  const transactionStatus = data.vnp_TransactionStatus ?? "";
  return {
    // 00 = đã nhận yêu cầu; trạng thái 07 (nghi gian lận) và 09 (bị từ chối) thì không tính là hoàn tiền.
    accepted: data.vnp_ResponseCode === "00" && transactionStatus !== "07" && transactionStatus !== "09",
    responseCode: data.vnp_ResponseCode ?? "",
    transactionStatus,
    message: data.vnp_Message ?? "",
  };
}
