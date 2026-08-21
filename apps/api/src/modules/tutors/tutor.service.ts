import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { SearchTutorsInput, UpsertProfileInput } from "./tutor.validation";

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
    throw new AppError(400, "One or more subjectIds do not exist");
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
    throw new AppError(404, "You have not created a tutor profile yet");
  }
  return profile;
}

export async function getTutorById(id: string) {
  const profile = await prisma.tutorProfile.findUnique({
    where: { id },
    select: publicProfileSelect,
  });
  if (!profile) {
    throw new AppError(404, "Tutor not found");
  }
  return profile;
}

export async function searchTutors(filters: SearchTutorsInput) {
  return prisma.tutorProfile.findMany({
    where: {
      hourlyRate: {
        gte: filters.minPrice,
        lte: filters.maxPrice,
      },
      ...(filters.subjectId
        ? { tutorSubjects: { some: { subjectId: filters.subjectId } } }
        : {}),
    },
    select: publicProfileSelect,
    orderBy: { createdAt: "desc" },
  });
}
