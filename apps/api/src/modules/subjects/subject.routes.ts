import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { listSubjectsHandler } from "./subject.controller";

export const subjectRouter = Router();

subjectRouter.get("/", asyncHandler(listSubjectsHandler));
