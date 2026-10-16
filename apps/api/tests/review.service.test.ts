import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { AppError } from "../src/lib/AppError";
import * as reviewService from "../src/modules/reviews/review.service";
import * as tutorService from "../src/modules/tutors/tutor.service";
import { createReviewSchema } from "../src/modules/reviews/review.validation";

const emails = {
  tutorA: "test.rev.tutora@studybridge.dev",
  tutorB: "test.rev.tutorb@studybridge.dev",
  student: "test.rev.student@studybridge.dev",
  other: "test.rev.other@studybridge.dev",
};
let tutorAUserId: string, tutorBUserId: string, studentId: string, otherId: string;
let profileA: string, profileB: string, subjectId: string;
const bookingIds: string[] = [];
let slot = 0;

async function booking(profileId: string, status: "COMPLETED" | "CONFIRMED") {
  const start = new Date(Date.UTC(2033, 0, 1 + slot++, 11, 0, 0));
  const b = await prisma.booking.create({
    data: { studentId, tutorProfileId: profileId, subjectId, status, startTime: start, endTime: new Date(start.getTime() + 3_600_000) },
  });
  bookingIds.push(b.id);
  return b;
}

describe("review.service", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    const passwordHash = await bcrypt.hash("password123", 10);
    const mk = async (email: string, fullName: string, role: "TUTOR" | "STUDENT") =>
      (await prisma.user.create({ data: { email, passwordHash, fullName, role } })).id;
    tutorAUserId = await mk(emails.tutorA, "Rev Tutor A", "TUTOR");
    tutorBUserId = await mk(emails.tutorB, "Rev Tutor B", "TUTOR");
    studentId = await mk(emails.student, "Rev Student", "STUDENT");
    otherId = await mk(emails.other, "Rev Other", "STUDENT");
    subjectId = (await prisma.subject.upsert({ where: { name: "Toán học" }, update: {}, create: { name: "Toán học" } })).id;
    profileA = (await prisma.tutorProfile.create({ data: { userId: tutorAUserId, hourlyRate: 100000 } })).id;
    profileB = (await prisma.tutorProfile.create({ data: { userId: tutorBUserId, hourlyRate: 100000 } })).id;
    for (const id of [profileA, profileB]) await prisma.tutorSubject.create({ data: { tutorProfileId: id, subjectId } });
  });

  afterAll(async () => {
    await prisma.review.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.tutorSubject.deleteMany({ where: { tutorProfileId: { in: [profileA, profileB] } } });
    await prisma.tutorProfile.deleteMany({ where: { id: { in: [profileA, profileB] } } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await prisma.$disconnect();
  });

  it("rejects ratings outside 1-5 at the validation layer", () => {
    expect(() => createReviewSchema.parse({ rating: 6 })).toThrow();
    expect(() => createReviewSchema.parse({ rating: 0 })).toThrow();
    expect(() => createReviewSchema.parse({ rating: 3.5 })).toThrow();
    expect(createReviewSchema.parse({ rating: "4" }).rating).toBe(4);
  });

  it("is also enforced by the database itself (CHECK constraint), not just by the app", async () => {
    const b = await booking(profileA, "COMPLETED");
    await expect(
      prisma.review.create({ data: { bookingId: b.id, studentId, tutorProfileId: profileA, rating: 6 } })
    ).rejects.toThrow();
  });

  it("only allows reviewing a completed session", async () => {
    const b = await booking(profileA, "CONFIRMED");
    await expect(reviewService.createReview(studentId, b.id, { rating: 5 })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("only allows the student of that booking to review it", async () => {
    const b = await booking(profileA, "COMPLETED");
    await expect(reviewService.createReview(otherId, b.id, { rating: 5 })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("allows one review per booking", async () => {
    const b = await booking(profileA, "COMPLETED");
    const review = await reviewService.createReview(studentId, b.id, { rating: 5, comment: "Dạy rất dễ hiểu" });
    expect(review.rating).toBe(5);
    await expect(reviewService.createReview(studentId, b.id, { rating: 1 })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("averages ratings per tutor and reports zero reviews as null", async () => {
    const b = await booking(profileA, "COMPLETED");
    await reviewService.createReview(studentId, b.id, { rating: 4 });

    const summaries = await reviewService.getRatingSummaries([profileA, profileB]);
    expect(summaries.get(profileA)).toEqual({ average: 4.5, count: 2 });
    expect(summaries.get(profileB)).toEqual({ average: null, count: 0 });
  });

  it("lists a tutor's reviews with their summary", async () => {
    const { reviews, summary } = await reviewService.listTutorReviews(profileA);
    expect(reviews).toHaveLength(2);
    expect(summary).toEqual({ average: 4.5, count: 2 });
    expect(reviews[0].student.fullName).toBe("Rev Student");
  });

  it("filters search results by minimum average rating", async () => {
    const ids = async (minRating: number) =>
      (await tutorService.searchTutors({ minRating, subjectId })).map((t) => t.id);
    expect(await ids(4)).toContain(profileA);
    expect(await ids(5)).not.toContain(profileA);
    expect(await ids(1)).not.toContain(profileB); // chưa có đánh giá nào thì không đạt bất kỳ mức tối thiểu nào
  });

  it("attaches the rating to search results", async () => {
    const found = (await tutorService.searchTutors({ subjectId })).find((t) => t.id === profileA)!;
    expect(found.rating).toEqual({ average: 4.5, count: 2 });
  });

  it("hides deactivated tutors from search", async () => {
    await prisma.user.update({ where: { id: tutorAUserId }, data: { isActive: false } });
    const ids = (await tutorService.searchTutors({ subjectId })).map((t) => t.id);
    expect(ids).not.toContain(profileA);
    expect(ids).toContain(profileB);
  });

  it("returns 404 for the reviews of a tutor that does not exist", async () => {
    await expect(reviewService.listTutorReviews("00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(AppError);
  });
});
