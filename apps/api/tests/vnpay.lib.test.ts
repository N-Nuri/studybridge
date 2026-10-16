import { buildPaymentUrl, signQuery, verifyVnpayQuery } from "../src/lib/vnpay";
import { formatVnTimestamp } from "../src/lib/timezone";

const SECRET = "TESTSECRETTESTSECRETTESTSECRET12";
const cfg = {
  tmnCode: "TESTCODE",
  hashSecret: SECRET,
  payUrl: "https://sandbox.example/pay",
  apiUrl: "https://sandbox.example/api",
};

function parse(query: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(query));
}

describe("vnpay signing", () => {
  it("round-trips: a signed query verifies, including values with spaces", () => {
    const signed = signQuery({ vnp_OrderInfo: "Thanh toan lich hoc", vnp_Amount: "1000000" }, SECRET);
    expect(verifyVnpayQuery(parse(signed), SECRET)).toBe(true);
  });

  it("rejects a tampered amount", () => {
    const params = parse(signQuery({ vnp_Amount: "1000000", vnp_TxnRef: "abc" }, SECRET));
    params.vnp_Amount = "100";
    expect(verifyVnpayQuery(params, SECRET)).toBe(false);
  });

  it("rejects a signature made with a different secret", () => {
    const params = parse(signQuery({ vnp_TxnRef: "abc" }, "ANOTHERSECRETANOTHERSECRET12345"));
    expect(verifyVnpayQuery(params, SECRET)).toBe(false);
  });

  it("rejects a query with no signature", () => {
    expect(verifyVnpayQuery({ vnp_TxnRef: "abc" }, SECRET)).toBe(false);
  });

  it("is independent of parameter order", () => {
    const a = signQuery({ vnp_A: "1", vnp_B: "2" }, SECRET);
    const b = signQuery({ vnp_B: "2", vnp_A: "1" }, SECRET);
    expect(a).toBe(b);
  });
});

describe("buildPaymentUrl", () => {
  const now = new Date("2030-06-10T11:00:00.000Z");
  const url = buildPaymentUrl(cfg, {
    txnRef: "REF123",
    amountVnd: 120000,
    orderInfo: "Thanh toan lich hoc abc",
    returnUrl: "http://localhost:4000/api/payments/vnpay/return",
    ipAddr: "127.0.0.1",
    now,
  });
  const params = parse(url.split("?")[1]);

  it("multiplies the amount by 100 as VNPay requires", () => {
    expect(params.vnp_Amount).toBe("12000000");
  });

  it("formats dates as GMT+7 yyyyMMddHHmmss and sets a 15 minute expiry", () => {
    expect(params.vnp_CreateDate).toBe("20300610180000");
    expect(params.vnp_ExpireDate).toBe("20300610181500");
  });

  it("produces a URL whose own signature verifies", () => {
    expect(url.startsWith("https://sandbox.example/pay?")).toBe(true);
    expect(verifyVnpayQuery(params, SECRET)).toBe(true);
  });
});

describe("formatVnTimestamp", () => {
  it("rolls over to the next VN calendar day", () => {
    expect(formatVnTimestamp(new Date("2030-12-31T18:30:05.000Z"))).toBe("20310101013005");
  });
});
