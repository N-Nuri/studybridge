import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import {
  getMyProfileHandler,
  getTutorByIdHandler,
  searchTutorsHandler,
  upsertMyProfileHandler,
} from "./tutor.controller";
import { listTutorReviewsHandler } from "../reviews/review.controller";

export const tutorRouter = Router();

// Specific routes ("/me") must be registered before the "/:id" wildcard,
// otherwise Express would treat "me" as an :id value.
tutorRouter.get("/me", authenticate, authorize("TUTOR"), asyncHandler(getMyProfileHandler));
tutorRouter.put("/me", authenticate, authorize("TUTOR"), asyncHandler(upsertMyProfileHandler));

tutorRouter.get("/", asyncHandler(searchTutorsHandler));
tutorRouter.get("/:id/reviews", asyncHandler(listTutorReviewsHandler));
tutorRouter.get("/:id", asyncHandler(getTutorByIdHandler));
