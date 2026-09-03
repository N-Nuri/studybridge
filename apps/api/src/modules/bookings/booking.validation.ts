import { z } from "zod";

const MIN_DURATION_MINUTES = 30;
const MAX_DURATION_MINUTES = 4 * 60;

export const createBookingSchema = z
  .object({
    tutorProfileId: z.string().uuid(),
    subjectId: z.string().uuid(),
    // Bắt buộc có offset (vd "+07:00") để không phụ thuộc múi giờ máy client/server.
    startTime: z.string().datetime({ offset: true }),
    endTime: z.string().datetime({ offset: true }),
  })
  .refine((v) => new Date(v.startTime) > new Date(), {
    message: "Không thể đặt lịch trong quá khứ",
    path: ["startTime"],
  })
  .refine((v) => new Date(v.endTime) > new Date(v.startTime), {
    message: "Giờ kết thúc phải sau giờ bắt đầu",
    path: ["endTime"],
  })
  .refine(
    (v) => {
      const minutes = (new Date(v.endTime).getTime() - new Date(v.startTime).getTime()) / 60000;
      return minutes >= MIN_DURATION_MINUTES && minutes <= MAX_DURATION_MINUTES;
    },
    { message: `Buổi học phải dài từ ${MIN_DURATION_MINUTES} phút đến ${MAX_DURATION_MINUTES / 60} giờ`, path: ["endTime"] }
  );

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
