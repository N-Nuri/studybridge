import type { Request, Response } from "express";
import * as authService from "./auth.service";
import { loginSchema, refreshSchema, registerSchema } from "./auth.validation";

export async function registerHandler(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);
  const result = await authService.register(input);
  res.status(201).json(result);
}

export async function loginHandler(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);
  const result = await authService.login(input);
  res.status(200).json(result);
}

export async function refreshHandler(req: Request, res: Response) {
  const input = refreshSchema.parse(req.body);
  const result = await authService.refresh(input.refreshToken);
  res.status(200).json(result);
}

export async function meHandler(req: Request, res: Response) {
  res.status(200).json({ user: req.user });
}
