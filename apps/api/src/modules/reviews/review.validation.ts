import { z } from "zod";

export const createReviewSchema = z.object({
  rating: z.coerce.number().int("Điểm phải là số nguyên").min(1, "Điểm thấp nhất là 1").max(5, "Điểm cao nhất là 5"),
  comment: z.string().trim().max(1000, "Nhận xét tối đa 1000 ký tự").optional(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
