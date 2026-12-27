import { z } from "zod";

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Tin nhắn không được để trống").max(2000, "Tin nhắn tối đa 2000 ký tự"),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
