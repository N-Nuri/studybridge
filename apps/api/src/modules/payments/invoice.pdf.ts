import path from "path";
import PDFDocument from "pdfkit";

export type InvoiceData = {
  invoiceNo: string;
  paidAt: Date;
  status: "PAID" | "REFUNDED";
  studentName: string;
  tutorName: string;
  subjectName: string;
  start: Date;
  end: Date;
  hourlyRate: number;
  amount: number;
  vnpayTxnNo: string;
};

// Font mặc định của PDFKit (Helvetica) không có dấu tiếng Việt, nên phải nhúng font đầy đủ.
const FONT_DIR = path.join(path.dirname(require.resolve("dejavu-fonts-ttf/package.json")), "ttf");
const FONT_REGULAR = path.join(FONT_DIR, "DejaVuSans.ttf");
const FONT_BOLD = path.join(FONT_DIR, "DejaVuSans-Bold.ttf");

const INK = "#1b2027";
const MUTED = "#6b7280";
const LINE = "#d1d5db";

const money = (n: number) => `${new Intl.NumberFormat("vi-VN").format(Math.round(n))} ₫`;
const vnDateTime = (d: Date) =>
  d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const vnTime = (d: Date) =>
  d.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
const vnDate = (d: Date) =>
  d.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export function buildInvoicePdf(data: InvoiceData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      info: { Title: `Hóa đơn ${data.invoiceNo}`, Author: "StudyBridge" },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.registerFont("regular", FONT_REGULAR);
    doc.registerFont("bold", FONT_BOLD);

    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    const width = right - left;

    // Đầu trang
    doc.font("bold").fontSize(22).fillColor(INK).text("StudyBridge", left, 50);
    doc.font("regular").fontSize(9).fillColor(MUTED).text("Nền tảng đặt lịch học 1-kèm-1", left, 78);
    doc.font("bold").fontSize(16).fillColor(INK).text("HÓA ĐƠN THANH TOÁN", left, 50, { width, align: "right" });
    doc.font("regular").fontSize(10).fillColor(MUTED);
    doc.text(`Số: ${data.invoiceNo}`, left, 74, { width, align: "right" });
    doc.text(`Ngày thanh toán: ${vnDateTime(data.paidAt)}`, left, 88, { width, align: "right" });

    doc.moveTo(left, 115).lineTo(right, 115).strokeColor(LINE).lineWidth(1).stroke();

    // Các bên
    const partiesTop = 135;
    doc.font("regular").fontSize(9).fillColor(MUTED).text("HỌC VIÊN", left, partiesTop);
    doc.font("bold").fontSize(12).fillColor(INK).text(data.studentName, left, partiesTop + 14);
    doc.font("regular").fontSize(9).fillColor(MUTED).text("GIA SƯ", left + width / 2, partiesTop);
    doc.font("bold").fontSize(12).fillColor(INK).text(data.tutorName, left + width / 2, partiesTop + 14);

    // Bảng khoản mục
    const hours = (data.end.getTime() - data.start.getTime()) / 3_600_000;
    const hoursLabel = `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(hours)} giờ`;
    const tableTop = 205;
    const colRate = left + width * 0.5;
    const colQty = left + width * 0.68;
    const colAmount = left + width * 0.82;

    doc.rect(left, tableTop, width, 24).fillColor("#f3f4f6").fill();
    doc.font("bold").fontSize(9).fillColor(INK);
    doc.text("Nội dung", left + 8, tableTop + 8);
    doc.text("Đơn giá/giờ", colRate, tableTop + 8, { width: colQty - colRate - 8, align: "right" });
    doc.text("SL", colQty, tableTop + 8, { width: colAmount - colQty - 8, align: "right" });
    doc.text("Thành tiền", colAmount, tableTop + 8, { width: right - colAmount - 8, align: "right" });

    const rowTop = tableTop + 34;
    doc.font("bold").fontSize(10).fillColor(INK).text(`Buổi học ${data.subjectName}`, left + 8, rowTop, {
      width: colRate - left - 16,
    });
    doc.font("regular").fontSize(9).fillColor(MUTED).text(
      `${vnDate(data.start)}, ${vnTime(data.start)} – ${vnTime(data.end)} (giờ Việt Nam)`,
      left + 8,
      rowTop + 15,
      { width: colRate - left - 16 }
    );
    doc.font("regular").fontSize(10).fillColor(INK);
    doc.text(money(data.hourlyRate), colRate, rowTop, { width: colQty - colRate - 8, align: "right" });
    doc.text(hoursLabel, colQty, rowTop, { width: colAmount - colQty - 8, align: "right" });
    doc.text(money(data.amount), colAmount, rowTop, { width: right - colAmount - 8, align: "right" });

    const rowBottom = rowTop + 42;
    doc.moveTo(left, rowBottom).lineTo(right, rowBottom).strokeColor(LINE).stroke();

    // Tổng cộng
    doc.font("regular").fontSize(11).fillColor(MUTED).text("Tổng thanh toán", left, rowBottom + 16, {
      width: colAmount - left - 8,
      align: "right",
    });
    doc.font("bold").fontSize(14).fillColor(INK).text(money(data.amount), colAmount - 20, rowBottom + 13, {
      width: right - colAmount + 12,
      align: "right",
    });

    // Thông tin giao dịch
    const infoTop = rowBottom + 70;
    doc.font("regular").fontSize(9).fillColor(MUTED).text("PHƯƠNG THỨC", left, infoTop);
    doc.font("regular").fontSize(11).fillColor(INK).text("Cổng thanh toán VNPay", left, infoTop + 14);
    doc.font("regular").fontSize(9).fillColor(MUTED).text("MÃ GIAO DỊCH VNPAY", left + width / 2, infoTop);
    doc.font("regular").fontSize(11).fillColor(INK).text(data.vnpayTxnNo, left + width / 2, infoTop + 14);
    doc.font("regular").fontSize(9).fillColor(MUTED).text("TRẠNG THÁI", left, infoTop + 46);
    doc.font("bold").fontSize(11).fillColor(data.status === "REFUNDED" ? "#b91c1c" : "#047857").text(
      data.status === "REFUNDED" ? "Đã hoàn tiền" : "Đã thanh toán",
      left,
      infoTop + 60
    );

    // Dấu mờ khi đã hoàn tiền
    if (data.status === "REFUNDED") {
      doc.save();
      doc.opacity(0.12).fillColor("#b91c1c").font("bold").fontSize(44);
      doc.rotate(-20, { origin: [doc.page.width / 2, 540] });
      doc.text("ĐÃ HOÀN TIỀN", left, 515, { width, align: "center", lineBreak: false });
      doc.restore();
    }

    // Chân trang
    doc.font("regular").fontSize(8).fillColor(MUTED).text(
      "Chứng từ xác nhận giao dịch trên StudyBridge (môi trường thử nghiệm), không phải hóa đơn VAT.",
      left,
      doc.page.height - 80,
      { width, align: "center" }
    );

    doc.end();
  });
}
