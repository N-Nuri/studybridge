import type { Request, Response } from "express";
import * as messageService from "./message.service";
import { sendMessageSchema } from "./message.validation";

export async function listMessagesHandler(req: Request, res: Response) {
  const messages = await messageService.listMessages(req.user!.userId, req.params.id);
  res.status(200).json({ messages });
}

export async function sendMessageHandler(req: Request, res: Response) {
  const input = sendMessageSchema.parse(req.body);
  const message = await messageService.sendMessage(req.user!.userId, req.params.id, input);
  res.status(201).json({ message });
}
