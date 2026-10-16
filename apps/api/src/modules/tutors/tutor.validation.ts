import { z } from "zod";

export const upsertProfileSchema = z.object({
  bio: z.string().max(1000).optional(),
  hourlyRate: z.coerce.number().positive("Hourly rate must be greater than 0"),
  subjectIds: z.array(z.string().uuid()).min(1, "Select at least one subject"),
});

export const searchTutorsSchema = z.object({
  subjectId: z.string().uuid().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().positive().optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
});

export type UpsertProfileInput = z.infer<typeof upsertProfileSchema>;
export type SearchTutorsInput = z.infer<typeof searchTutorsSchema>;
