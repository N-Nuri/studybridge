import { z } from "zod";

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(["STUDENT", "TUTOR", "ADMIN"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const setActiveSchema = z.object({
  isActive: z.boolean(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
