import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/AppError";
import { TokenPayload, verifyAccessToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(new AppError(401, "Missing or invalid Authorization header"));
  }

  let payload: TokenPayload;
  try {
    payload = verifyAccessToken(header.slice("Bearer ".length));
  } catch {
    return next(new AppError(401, "Invalid or expired access token"));
  }

  // JWT vẫn hợp lệ tới khi hết hạn dù admin vừa khoá tài khoản — nên mỗi request phải hỏi lại DB
  // thì việc khoá mới có hiệu lực ngay (đánh đổi: thêm 1 truy vấn nhẹ theo khoá chính cho mỗi request).
  prisma.user
    .findUnique({ where: { id: payload.userId }, select: { isActive: true } })
    .then((user) => {
      if (!user) return next(new AppError(401, "User no longer exists"));
      if (!user.isActive) return next(new AppError(403, "Tài khoản của bạn đã bị khoá"));
      req.user = payload;
      next();
    })
    .catch(next);
}

export function authorize(...allowedRoles: TokenPayload["role"][]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new AppError(401, "Not authenticated");
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, "You do not have permission to perform this action");
    }
    next();
  };
}
