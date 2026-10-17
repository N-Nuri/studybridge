import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import { listUsersHandler, setUserActiveHandler, statsHandler } from "./admin.controller";

export const adminRouter = Router();

// Gắn 1 lần ở đầu router: mọi route thêm vào sau này mặc định chỉ dành cho ADMIN, không thể quên.
adminRouter.use(authenticate, authorize("ADMIN"));

adminRouter.get("/stats", asyncHandler(statsHandler));
adminRouter.get("/users", asyncHandler(listUsersHandler));
adminRouter.patch("/users/:id/active", asyncHandler(setUserActiveHandler));
