import type { Request, Response } from "express";
import * as subjectService from "./subject.service";

export async function listSubjectsHandler(_req: Request, res: Response) {
  const subjects = await subjectService.listSubjects();
  res.status(200).json({ subjects });
}
