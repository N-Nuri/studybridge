import type { Request, Response } from "express";
import * as reviewService from "./review.service";
import { createReviewSchema } from "./review.validation";

export async function createReviewHandler(req: Request, res: Response) {
  const input = createReviewSchema.parse(req.body);
  const review = await reviewService.createReview(req.user!.userId, req.params.id, input);
  res.status(201).json({ review });
}

export async function listTutorReviewsHandler(req: Request, res: Response) {
  const result = await reviewService.listTutorReviews(req.params.id);
  res.status(200).json(result);
}
