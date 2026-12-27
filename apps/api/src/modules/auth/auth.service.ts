import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/AppError";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../lib/jwt";
import { LoginInput, RegisterInput } from "./auth.validation";

const SALT_ROUNDS = 10;

function issueTokens(user: { id: string; role: "STUDENT" | "TUTOR" | "ADMIN" }) {
  const payload = { userId: user.id, role: user.role };
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
}

/** Tìm theo email không phân biệt hoa thường (tài khoản cũ có thể được lưu kèm chữ hoa). */
async function findByEmail(email: string) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM users WHERE lower(email) = lower(${email}) ORDER BY (email = ${email}) DESC LIMIT 1`;
  return rows.length ? prisma.user.findUnique({ where: { id: rows[0].id } }) : null;
}

export async function register(input: RegisterInput) {
  if (await findByEmail(input.email)) {
    throw new AppError(409, "Email này đã được đăng ký");
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      role: input.role,
    },
  });

  return {
    user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    ...issueTokens(user),
  };
}

export async function login(input: LoginInput) {
  const user = await findByEmail(input.email);
  if (!user) {
    throw new AppError(401, "Email hoặc mật khẩu không đúng");
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(401, "Email hoặc mật khẩu không đúng");
  }
  // Kiểm tra sau khi mật khẩu đúng: người lạ đoán email không biết được tài khoản nào đang bị khoá.
  if (!user.isActive) {
    throw new AppError(403, "Tài khoản của bạn đã bị khoá. Vui lòng liên hệ quản trị viên.");
  }

  return {
    user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    ...issueTokens(user),
  };
}

export async function refresh(refreshToken: string) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(401, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
  }

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) {
    throw new AppError(401, "Tài khoản không còn tồn tại");
  }
  if (!user.isActive) {
    throw new AppError(403, "Tài khoản của bạn đã bị khoá. Vui lòng liên hệ quản trị viên.");
  }

  return issueTokens(user);
}
