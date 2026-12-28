import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { notifyUser } from "../../realtime/notify";
import { CreateReviewInput } from "./review.validation";

export type RatingSummary = { average: number | null; count: number };

export async function createReview(studentId: string, bookingId: string, input: CreateReviewInput) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { tutorProfile: true, review: true, student: { select: { fullName: true } } },
  });
  if (!booking) throw new AppError(404, "Không tìm thấy lịch học");
  if (booking.studentId !== studentId) throw new AppError(403, "Đây không phải lịch học của bạn");
  if (booking.status !== "COMPLETED") {
    throw new AppError(400, "Chỉ đánh giá được buổi học đã hoàn thành");
  }
  if (booking.review) throw new AppError(409, "Bạn đã đánh giá buổi học này rồi");

  try {
    const review = await prisma.review.create({
      data: {
        bookingId,
        studentId,
        tutorProfileId: booking.tutorProfileId,
        rating: input.rating,
        comment: input.comment || null,
      },
      include: { student: { select: { id: true, fullName: true } } },
    });

    notifyUser(booking.tutorProfile.userId, {
      type: "review:new",
      message: `${booking.student.fullName} vừa đánh giá bạn ${input.rating} sao`,
      bookingId,
    });
    return review;
  } catch (err) {
    // Hai yêu cầu đánh giá cùng lúc cùng vượt qua bước kiểm tra ở trên: ràng buộc unique của DB là chốt chặn cuối.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new AppError(409, "Bạn đã đánh giá buổi học này rồi");
    }
    throw err;
  }
}

/** Điểm trung bình + số lượt đánh giá cho nhiều gia sư bằng 1 truy vấn (tránh N+1 khi liệt kê). */
export async function getRatingSummaries(tutorProfileIds: string[]): Promise<Map<string, RatingSummary>> {
  const result = new Map<string, RatingSummary>(tutorProfileIds.map((id) => [id, { average: null, count: 0 }]));
  if (tutorProfileIds.length === 0) return result;

  const rows = await prisma.review.groupBy({
    by: ["tutorProfileId"],
    where: { tutorProfileId: { in: tutorProfileIds } },
    _avg: { rating: true },
    _count: { rating: true },
  });
  for (const row of rows) {
    result.set(row.tutorProfileId, {
      average: row._avg.rating === null ? null : Math.round(row._avg.rating * 10) / 10,
      count: row._count.rating,
    });
  }
  return result;
}

export async function listTutorReviews(tutorProfileId: string, limit = 50) {
  const tutor = await prisma.tutorProfile.findFirst({ where: { id: tutorProfileId, user: { isActive: true } } });
  if (!tutor) throw new AppError(404, "Không tìm thấy gia sư");

  const [reviews, summaries] = await Promise.all([
    prisma.review.findMany({
      where: { tutorProfileId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        student: { select: { id: true, fullName: true } },
      },
    }),
    getRatingSummaries([tutorProfileId]),
  ]);
  return { reviews, summary: summaries.get(tutorProfileId)! };
}
