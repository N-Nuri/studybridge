import type { Request, Response } from "express";
import * as availabilityService from "./availability.service";
import { createAvailabilitySchema } from "./availability.validation";

export async function createMyAvailabilityHandler(req: Request, res: Response) {
  const input = createAvailabilitySchema.parse(req.body);
  const slot = await availabilityService.createForMe(req.user!.userId, input);
  res.status(201).json({ slot });
}

export async function listMyAvailabilityHandler(req: Request, res: Response) {
  const slots = await availabilityService.listMine(req.user!.userId);
  res.status(200).json({ slots });
}

export async function listTutorAvailabilityHandler(req: Request, res: Response) {
  const slots = await availabilityService.listForTutorProfile(req.params.tutorProfileId);
  res.status(200).json({ slots });
}

export async function deleteMyAvailabilityHandler(req: Request, res: Response) {
  await availabilityService.deleteMine(req.user!.userId, req.params.id);
  res.status(204).send();
}
