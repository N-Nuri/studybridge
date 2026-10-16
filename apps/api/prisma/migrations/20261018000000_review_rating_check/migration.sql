-- Prisma cannot express CHECK constraints, so this lives only in SQL: the database itself refuses a rating outside 1-5
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
