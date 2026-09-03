import { z } from "zod";

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const createAvailabilitySchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: z.string().regex(timeRegex, "Định dạng giờ phải là HH:mm"),
    endTime: z.string().regex(timeRegex, "Định dạng giờ phải là HH:mm"),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: "Giờ kết thúc phải sau giờ bắt đầu",
    path: ["endTime"],
  });

export type CreateAvailabilityInput = z.infer<typeof createAvailabilitySchema>;
