import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { AppError } from "../src/lib/AppError";
import { buildInvoicePdf, InvoiceData } from "../src/modules/payments/invoice.pdf";
import { getInvoicePdf } from "../src/modules/payments/invoice.service";
import { repairDemoPayments } from "../prisma/seed-demo";

const sample: InvoiceData = {
  invoiceNo: "SB-20301010-ABCD1234",
  paidAt: new Date("2030-06-10T05:00:00.000Z"),
  status: "PAID",
  studentName: "Nguyễn Văn Học",
  tutorName: "Trần Thị Gia Sư",
  subjectName: "Toán học",
  start: new Date("2030-06-10T11:00:00.000Z"),
  end: new Date("2030-06-10T12:30:00.000Z"),
  hourlyRate: 150000,
  amount: 225000,
  vnpayTxnNo: "15707008",
};

describe("buildInvoicePdf", () => {
  it("produces a real PDF", async () => {
    const pdf = await buildInvoicePdf(sample);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });

  it("embeds DejaVu Sans, so Vietnamese diacritics do not fall back to a font without them", async () => {
    const pdf = await buildInvoicePdf(sample);
    expect(pdf.toString("latin1")).toContain("DejaVuSans");
  });

  it("builds a refunded invoice too", async () => {
    const pdf = await buildInvoicePdf({ ...sample, status: "REFUNDED" });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});

describe("getInvoicePdf", () => {
  const emails = ["test.inv.tutor@studybridge.dev", "test.inv.student@studybridge.dev", "test.inv.other@studybridge.dev"];
  let tutorId: string, studentId: string, otherId: string, profileId: string, subjectId: string;
  const bookingIds: string[] = [];

  async function booking(startIso: string, payment?: { status: "PENDING" | "PAID" | "REFUNDED"; paid: boolean }) {
    const start = new Date(startIso);
    const b = await prisma.booking.create({
      data: {
        studentId,
        tutorProfileId: profileId,
        subjectId,
        startTime: start,
        endTime: new Date(start.getTime() + 3_600_000),
        ...(payment && {
          payment: {
            create: {
              amount: 100000,
              status: payment.status,
              providerRef: `inv-${startIso}`,
              providerTxnNo: payment.paid ? "15707008" : null,
              paidAt: payment.paid ? new Date() : null,
            },
          },
        }),
      },
    });
    bookingIds.push(b.id);
    return b;
  }

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    const passwordHash = await bcrypt.hash("password123", 10);
    tutorId = (await prisma.user.create({ data: { email: emails[0], passwordHash, fullName: "Inv Tutor", role: "TUTOR" } })).id;
    studentId = (await prisma.user.create({ data: { email: emails[1], passwordHash, fullName: "Inv Student", role: "STUDENT" } })).id;
    otherId = (await prisma.user.create({ data: { email: emails[2], passwordHash, fullName: "Inv Other", role: "STUDENT" } })).id;
    subjectId = (await prisma.subject.upsert({ where: { name: "Toán học" }, update: {}, create: { name: "Toán học" } })).id;
    profileId = (await prisma.tutorProfile.create({ data: { userId: tutorId, hourlyRate: 100000 } })).id;
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.tutorProfile.deleteMany({ where: { id: profileId } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.$disconnect();
  });

  it("gives both the student and the tutor the invoice of a paid booking", async () => {
    const b = await booking("2032-01-05T11:00:00.000Z", { status: "PAID", paid: true });
    const asStudent = await getInvoicePdf(studentId, b.id);
    const asTutor = await getInvoicePdf(tutorId, b.id);
    expect(asStudent.filename).toMatch(/^SB-\d{8}-[0-9A-F]{8}\.pdf$/);
    expect(asTutor.pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("refuses someone who is not part of the booking", async () => {
    const b = await booking("2032-01-12T11:00:00.000Z", { status: "PAID", paid: true });
    await expect(getInvoicePdf(otherId, b.id)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("has no invoice before a successful payment", async () => {
    const none = await booking("2032-01-19T11:00:00.000Z");
    const pending = await booking("2032-01-26T11:00:00.000Z", { status: "PENDING", paid: false });
    await expect(getInvoicePdf(studentId, none.id)).rejects.toBeInstanceOf(AppError);
    await expect(getInvoicePdf(studentId, pending.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("still issues the invoice after a refund, marked as refunded", async () => {
    const b = await booking("2032-02-02T11:00:00.000Z", { status: "REFUNDED", paid: true });
    const { pdf } = await getInvoicePdf(studentId, b.id);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("lets demo payments print an invoice, without touching other incomplete payments", async () => {
    const demo = await booking("2030-07-01T11:00:00.000Z");
    const real = await booking("2030-07-02T11:00:00.000Z");
    for (const [bookingId, providerRef] of [[demo.id, "DEMO-test-invoice"], [real.id, "inv-no-txn"]]) {
      await prisma.payment.create({
        data: { bookingId, amount: 100000, status: "PAID", providerRef, paidAt: new Date() },
      });
    }

    await repairDemoPayments();

    const { pdf } = await getInvoicePdf(studentId, demo.id);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(getInvoicePdf(studentId, real.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});
