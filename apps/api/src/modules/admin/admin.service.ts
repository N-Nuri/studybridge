import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { cancelBooking } from "../bookings/booking.service";
import { ListUsersQuery } from "./admin.validation";

export async function getStats() {
  const [usersByRole, bookingsByStatus, paid, refunded, reviews, series] = await Promise.all([
    prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
    prisma.booking.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.payment.aggregate({ where: { status: "PAID" }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.payment.aggregate({ where: { status: "REFUNDED" }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.review.aggregate({ _avg: { rating: true }, _count: { _all: true } }),
    // 14 ngày gần nhất theo giờ Việt Nam, ngày không có dữ liệu vẫn có dòng (generate_series + LEFT JOIN) để biểu đồ liền mạch.
    // bookings.created_at là timestamp KHÔNG múi giờ (lưu UTC) nên phải "gắn nhãn UTC" rồi mới đổi sang giờ VN;
    // payments.paid_at là timestamptz nên đổi thẳng được. Làm ngược lại là lệch ngày với giao dịch lúc 0-7h sáng.
    prisma.$queryRaw<{ day: string; bookings: number; revenue: number }[]>`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
             COALESCE(b.n, 0)::int AS bookings,
             COALESCE(p.revenue, 0)::float8 AS revenue
      FROM generate_series(
             (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 13,
             (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
             interval '1 day') AS d(day)
      LEFT JOIN (
        SELECT ((created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS n
        FROM bookings GROUP BY 1
      ) b ON b.day = d.day::date
      LEFT JOIN (
        SELECT (paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, sum(amount) AS revenue
        FROM payments WHERE status = 'PAID' AND paid_at IS NOT NULL GROUP BY 1
      ) p ON p.day = d.day::date
      ORDER BY d.day`,
  ]);

  const sumCounts = (rows: { _count: { _all: number } }[]) => rows.reduce((sum, row) => sum + row._count._all, 0);

  return {
    users: {
      total: sumCounts(usersByRole),
      byRole: Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all])),
    },
    bookings: {
      total: sumCounts(bookingsByStatus),
      byStatus: Object.fromEntries(bookingsByStatus.map((r) => [r.status, r._count._all])),
    },
    revenue: {
      paidAmount: Number(paid._sum.amount ?? 0),
      paidCount: paid._count._all,
      refundedAmount: Number(refunded._sum.amount ?? 0),
      refundedCount: refunded._count._all,
    },
    reviews: {
      count: reviews._count._all,
      average: reviews._avg.rating === null ? null : Math.round(reviews._avg.rating * 10) / 10,
    },
    series,
  };
}

export async function listUsers(query: ListUsersQuery) {
  const where: Prisma.UserWhereInput = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.q
      ? {
          OR: [
            { email: { contains: query.q, mode: "insensitive" } },
            { fullName: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
    }),
  ]);
  return { users, total, page: query.page, pageSize: query.pageSize };
}

export type DeactivationReport = {
  cancelledBookings: number;
  failedBookings: { bookingId: string; reason: string }[];
};

export async function setUserActive(adminId: string, targetId: string, isActive: boolean) {
  const target = await prisma.user.findUnique({ where: { id: targetId } });
  if (!target) throw new AppError(404, "Không tìm thấy người dùng");
  if (target.id === adminId) throw new AppError(400, "Bạn không thể tự khoá chính mình");
  if (target.role === "ADMIN") throw new AppError(400, "Không thể khoá tài khoản quản trị viên khác");

  const report: DeactivationReport = { cancelledBookings: 0, failedBookings: [] };

  if (!isActive && target.isActive) {
    // Huỷ các lịch còn hiệu lực của tài khoản bị khoá (đi qua đúng cancelBooking nên lịch đã trả tiền
    // vẫn được hoàn tiền và bên còn lại vẫn nhận thông báo), rồi mới khoá.
    const open = await prisma.booking.findMany({
      where: {
        status: { in: ["PENDING", "CONFIRMED"] },
        OR: [{ studentId: targetId }, { tutorProfile: { userId: targetId } }],
      },
      select: { id: true },
    });
    for (const booking of open) {
      try {
        await cancelBooking(targetId, booking.id, { byAdmin: true });
        report.cancelledBookings += 1;
      } catch (err) {
        report.failedBookings.push({
          bookingId: booking.id,
          reason: err instanceof Error ? err.message : "Không rõ nguyên nhân",
        });
      }
    }
  }

  const user = await prisma.user.update({
    where: { id: targetId },
    data: { isActive },
    select: { id: true, email: true, fullName: true, role: true, isActive: true },
  });
  return { user, ...report };
}
