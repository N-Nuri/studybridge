import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { seedDemo } from "./seed-demo";

const subjects = [
  { name: "Toán học", description: "Đại số, hình học, giải tích" },
  { name: "Vật lý", description: "Cơ, nhiệt, điện, quang" },
  { name: "Hoá học", description: "Hoá vô cơ, hữu cơ" },
  { name: "Tiếng Anh", description: "Giao tiếp, ngữ pháp, luyện thi" },
  { name: "Ngữ văn", description: "Văn học, làm văn" },
  { name: "Tin học", description: "Lập trình cơ bản, tin học văn phòng" },
];

async function main() {
  for (const subject of subjects) {
    await prisma.subject.upsert({
      where: { name: subject.name },
      update: {},
      create: subject,
    });
  }
  console.log(`Seeded ${subjects.length} subjects`);

  // Tài khoản ADMIN không đăng ký công khai được (API /register chỉ nhận STUDENT/TUTOR),
  // nên tạo qua seed, lấy thông tin từ biến môi trường thay vì viết cứng mật khẩu trong code.
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    // .env là nguồn sự thật của tài khoản admin: chạy lại seed sẽ đặt lại mật khẩu theo .env
    // (nếu không, sửa ADMIN_PASSWORD rồi seed lại sẽ không có tác dụng với tài khoản đã tồn tại).
    await prisma.user.upsert({
      where: { email: ADMIN_EMAIL },
      update: { role: "ADMIN", isActive: true, passwordHash },
      create: { email: ADMIN_EMAIL, passwordHash, fullName: "Quản trị viên", role: "ADMIN" },
    });
    console.log(`Seeded admin account ${ADMIN_EMAIL}`);
  } else {
    console.log("ADMIN_EMAIL / ADMIN_PASSWORD not set, skipping admin account");
  }

  if (process.env.DEMO_PASSWORD) await seedDemo(process.env.DEMO_PASSWORD);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
