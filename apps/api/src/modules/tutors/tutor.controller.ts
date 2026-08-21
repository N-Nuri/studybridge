import type { Request, Response } from "express";
import * as tutorService from "./tutor.service";
import { searchTutorsSchema, upsertProfileSchema } from "./tutor.validation";

export async function searchTutorsHandler(req: Request, res: Response) {
  const filters = searchTutorsSchema.parse(req.query);
  const tutors = await tutorService.searchTutors(filters);
  res.status(200).json({ tutors });
}

export async function getTutorByIdHandler(req: Request, res: Response) {
  const tutor = await tutorService.getTutorById(req.params.id);
  res.status(200).json({ tutor });
}

export async function getMyProfileHandler(req: Request, res: Response) {
  const profile = await tutorService.getMyProfile(req.user!.userId);
  res.status(200).json({ profile });
}

export async function upsertMyProfileHandler(req: Request, res: Response) {
  const input = upsertProfileSchema.parse(req.body);
  const profile = await tutorService.upsertMyProfile(req.user!.userId, input);
  res.status(200).json({ profile });
}
