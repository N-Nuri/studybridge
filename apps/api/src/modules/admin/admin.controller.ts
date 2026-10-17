import type { Request, Response } from "express";
import * as adminService from "./admin.service";
import { listUsersQuerySchema, setActiveSchema } from "./admin.validation";

export async function statsHandler(_req: Request, res: Response) {
  res.status(200).json(await adminService.getStats());
}

export async function listUsersHandler(req: Request, res: Response) {
  const query = listUsersQuerySchema.parse(req.query);
  res.status(200).json(await adminService.listUsers(query));
}

export async function setUserActiveHandler(req: Request, res: Response) {
  const { isActive } = setActiveSchema.parse(req.body);
  res.status(200).json(await adminService.setUserActive(req.user!.userId, req.params.id, isActive));
}
