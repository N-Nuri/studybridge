import { z } from "zod";

export const upsertProfileSchema = z.object({
  bio: z.string().trim().max(1000, "Giới thiệu tối đa 1000 ký tự").optional(),
  // Trần để không tràn cột số trong database; sàn để buổi ngắn nhất vẫn đạt mức tối thiểu của cổng thanh toán.
  hourlyRate: z.coerce
    .number()
    .min(10_000, "Giá mỗi giờ tối thiểu 10.000đ")
    .max(10_000_000, "Giá mỗi giờ tối đa 10.000.000đ"),
  subjectIds: z.array(z.string().uuid()).min(1, "Chọn ít nhất một môn học"),
});

export const searchTutorsSchema = z.object({
  subjectId: z.string().uuid().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().positive().optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
});

export type UpsertProfileInput = z.infer<typeof upsertProfileSchema>;
export type SearchTutorsInput = z.infer<typeof searchTutorsSchema>;
