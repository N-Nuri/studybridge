import { z } from "zod";

export const sendMessageSchema = z.object({
  content: z.string().min(1, "Tin nhắn không được để trống").max(2000),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
