import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import {
  createMyAvailabilityHandler,
  deleteMyAvailabilityHandler,
  listMyAvailabilityHandler,
  listTutorAvailabilityHandler,
} from "./availability.controller";

export const availabilityRouter = Router();

// "/me/..." must be registered before "/:tutorProfileId/..." — same reason as tutor.routes.ts.
availabilityRouter.get(
  "/me/availability",
  authenticate,
  authorize("TUTOR"),
  asyncHandler(listMyAvailabilityHandler)
);
availabilityRouter.post(
  "/me/availability",
  authenticate,
  authorize("TUTOR"),
  asyncHandler(createMyAvailabilityHandler)
);
availabilityRouter.delete(
  "/me/availability/:id",
  authenticate,
  authorize("TUTOR"),
  asyncHandler(deleteMyAvailabilityHandler)
);

availabilityRouter.get("/:tutorProfileId/availability", asyncHandler(listTutorAvailabilityHandler));
