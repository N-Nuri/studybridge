import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { getRatingSummaries } from "../reviews/review.service";
import { SearchTutorsInput, UpsertProfileInput } from "./tutor.validation";

async function withRatings<T extends { id: string }>(profiles: T[]) {
  const summaries = await getRatingSummaries(profiles.map((p) => p.id));
  return profiles.map((p) => ({ ...p, rating: summaries.get(p.id)! }));
}

const publicProfileSelect = {
  id: true,
  bio: true,
  hourlyRate: true,
  createdAt: true,
  user: { select: { id: true, fullName: true } },
  tutorSubjects: { select: { subject: true } },
} as const;

export async function upsertMyProfile(userId: string, input: UpsertProfileInput) {
  const subjects = await prisma.subject.findMany({
    where: { id: { in: input.subjectIds } },
  });
  if (subjects.length !== input.subjectIds.length) {
    throw new AppError(400, "Môn học đã chọn không tồn tại");
  }

  return prisma.$transaction(async (tx) => {
    const profile = await tx.tutorProfile.upsert({
      where: { userId },
      update: { bio: input.bio, hourlyRate: input.hourlyRate },
      create: { userId, bio: input.bio, hourlyRate: input.hourlyRate },
    });

    await tx.tutorSubject.deleteMany({ where: { tutorProfileId: profile.id } });
    await tx.tutorSubject.createMany({
      data: input.subjectIds.map((subjectId) => ({ tutorProfileId: profile.id, subjectId })),
    });

    return tx.tutorProfile.findUniqueOrThrow({
      where: { id: profile.id },
      select: publicProfileSelect,
    });
  });
}

export async function getMyProfile(userId: string) {
  const profile = await prisma.tutorProfile.findUnique({
    where: { userId },
    select: publicProfileSelect,
  });
  if (!profile) {
    throw new AppError(404, "Bạn chưa tạo hồ sơ gia sư");
  }
  return (await withRatings([profile]))[0];
}

export async function getTutorById(id: string) {
  // Gia sư bị khoá không còn hiện trong tìm kiếm, nên mở thẳng đường dẫn cũng phải coi như không có.
  const profile = await prisma.tutorProfile.findFirst({
    where: { id, user: { isActive: true } },
    select: publicProfileSelect,
  });
  if (!profile) {
    throw new AppError(404, "Không tìm thấy gia sư");
  }
  return (await withRatings([profile]))[0];
}

export async function searchTutors(filters: SearchTutorsInput) {
  // Lọc theo điểm trung bình phải tính ở tầng DB (HAVING), không lọc sau khi đã lấy hết về.
  let ratedEnoughIds: string[] | undefined;
  if (filters.minRating !== undefined) {
    const rows = await prisma.review.groupBy({
      by: ["tutorProfileId"],
      having: { rating: { _avg: { gte: filters.minRating } } },
    });
    ratedEnoughIds = rows.map((r) => r.tutorProfileId);
  }

  const profiles = await prisma.tutorProfile.findMany({
    where: {
      user: { isActive: true },
      hourlyRate: {
        gte: filters.minPrice,
        lte: filters.maxPrice,
      },
      ...(filters.subjectId
        ? { tutorSubjects: { some: { subjectId: filters.subjectId } } }
        : {}),
      ...(ratedEnoughIds ? { id: { in: ratedEnoughIds } } : {}),
    },
    select: publicProfileSelect,
    orderBy: { createdAt: "desc" },
  });
  return withRatings(profiles);
}
