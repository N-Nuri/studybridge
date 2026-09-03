import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { CreateAvailabilityInput } from "./availability.validation";

async function getOwnTutorProfileOrThrow(userId: string) {
  const profile = await prisma.tutorProfile.findUnique({ where: { userId } });
  if (!profile) {
    throw new AppError(404, "You have not created a tutor profile yet");
  }
  return profile;
}

export async function createForMe(userId: string, input: CreateAvailabilityInput) {
  const profile = await getOwnTutorProfileOrThrow(userId);
  return prisma.availability.create({
    data: {
      tutorProfileId: profile.id,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
    },
  });
}

export async function listMine(userId: string) {
  const profile = await getOwnTutorProfileOrThrow(userId);
  return listForTutorProfile(profile.id);
}

export async function listForTutorProfile(tutorProfileId: string) {
  return prisma.availability.findMany({
    where: { tutorProfileId },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
}

export async function deleteMine(userId: string, availabilityId: string) {
  const profile = await getOwnTutorProfileOrThrow(userId);
  const slot = await prisma.availability.findUnique({ where: { id: availabilityId } });

  if (!slot || slot.tutorProfileId !== profile.id) {
    throw new AppError(404, "Availability slot not found");
  }

  await prisma.availability.delete({ where: { id: availabilityId } });
}
