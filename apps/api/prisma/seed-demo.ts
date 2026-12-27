import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";

// Dữ liệu demo cho bản chạy công khai: gia sư, học viên, lịch rảnh, buổi học, đánh giá.
// Chỉ chạy khi đặt biến DEMO_PASSWORD (mật khẩu chung của các tài khoản demo), nên mật khẩu không nằm trong code.
// Mọi email đều thuộc tên miền giả @studybridge.demo.

const tutors = [
  { key: "minhanh", fullName: "Trần Minh Anh", rate: 150000, subjects: ["Toán học", "Vật lý"], bio: "Sinh viên năm cuối Sư phạm Toán, dạy chậm và kỹ, ôn thi THPT." },
  { key: "quochuy", fullName: "Lê Quốc Huy", rate: 180000, subjects: ["Tiếng Anh"], bio: "IELTS 7.5, luyện nói và viết cho học sinh cấp 3 và sinh viên." },
  { key: "thuha", fullName: "Phạm Thu Hà", rate: 130000, subjects: ["Ngữ văn"], bio: "Hướng dẫn lập dàn ý và viết nghị luận." },
  { key: "ducnam", fullName: "Nguyễn Đức Nam", rate: 200000, subjects: ["Tin học", "Toán học"], bio: "Lập trình cơ bản với Python, có bài tập thực hành sau mỗi buổi." },
  { key: "ngoclinh", fullName: "Võ Ngọc Linh", rate: 140000, subjects: ["Hoá học"], bio: "Hệ thống lại lý thuyết và luyện đề Hoá." },
];

const students = [
  { key: "hocvien1", fullName: "Đặng Gia Bảo" },
  { key: "hocvien2", fullName: "Bùi Khánh Vy" },
  { key: "hocvien3", fullName: "Hồ Tuấn Kiệt" },
];

const email = (key: string) => `${key}@studybridge.demo`;

/** Thời điểm theo giờ Việt Nam (UTC+7), cách hôm nay `dayOffset` ngày. */
function vnTime(dayOffset: number, hour: number, minute = 0): Date {
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return new Date(Date.UTC(vnNow.getUTCFullYear(), vnNow.getUTCMonth(), vnNow.getUTCDate() + dayOffset, hour - 7, minute));
}

/** Hóa đơn cần mã giao dịch; thanh toán demo không đi qua VNPay nên lấy mã tham chiếu "DEMO-..." làm mã. */
export async function repairDemoPayments() {
  const payments = await prisma.payment.findMany({
    where: { providerRef: { startsWith: "DEMO-" }, providerTxnNo: null },
  });
  for (const p of payments) {
    await prisma.payment.update({ where: { id: p.id }, data: { providerTxnNo: p.providerRef } });
  }
}

export async function seedDemo(password: string) {
  if (password.length < 8) {
    console.log("DEMO_PASSWORD ngắn hơn 8 ký tự, bỏ qua dữ liệu demo");
    return;
  }
  if (await prisma.user.findUnique({ where: { email: email(tutors[0].key) } })) {
    console.log("Demo data already present, syncing demo passwords");
    // Như tài khoản admin: biến môi trường là nguồn đúng, đổi DEMO_PASSWORD thì lần khởi động sau áp dụng.
    await prisma.user.updateMany({
      where: { email: { in: [...tutors, ...students].map((u) => email(u.key)) } },
      data: { passwordHash: await bcrypt.hash(password, 10) },
    });
    await repairDemoPayments(); // sửa dữ liệu demo đã tạo từ bản cũ
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const subjectIds = new Map((await prisma.subject.findMany()).map((s) => [s.name, s.id]));
  const subjectId = (name: string) => subjectIds.get(name) as string;

  // Một giao dịch: hoặc tạo đủ, hoặc không tạo gì (lần khởi động sau chạy lại được).
  await prisma.$transaction(
    async (tx) => {
      const profiles: { id: string; userId: string; rate: number }[] = [];
      for (const t of tutors) {
        const user = await tx.user.create({ data: { email: email(t.key), fullName: t.fullName, passwordHash, role: "TUTOR" } });
        const profile = await tx.tutorProfile.create({
          data: {
            userId: user.id,
            bio: t.bio,
            hourlyRate: t.rate,
            tutorSubjects: { create: t.subjects.map((name) => ({ subjectId: subjectId(name) })) },
            availabilities: {
              create: [0, 1, 2, 3, 4, 5, 6].flatMap((dayOfWeek) => [
                { dayOfWeek, startTime: "18:00", endTime: "21:00" },
                ...(dayOfWeek === 0 || dayOfWeek === 6 ? [{ dayOfWeek, startTime: "08:00", endTime: "11:00" }] : []),
              ]),
            },
          },
        });
        profiles.push({ id: profile.id, userId: user.id, rate: t.rate });
      }

      const studentIds: string[] = [];
      for (const s of students) {
        const user = await tx.user.create({ data: { email: email(s.key), fullName: s.fullName, passwordHash, role: "STUDENT" } });
        studentIds.push(user.id);
      }

      // Buổi đã học: đã thanh toán và có đánh giá.
      const done = [
        { tutor: 0, student: 0, subject: "Toán học", day: -12, rating: 5, comment: "Giảng dễ hiểu, có nhiều ví dụ." },
        { tutor: 0, student: 1, subject: "Vật lý", day: -9, rating: 4, comment: "Buổi học đúng trọng tâm." },
        { tutor: 1, student: 2, subject: "Tiếng Anh", day: -7, rating: 5, comment: "Sửa phát âm rất kỹ." },
        { tutor: 2, student: 0, subject: "Ngữ văn", day: -5, rating: 4, comment: "Biết cách lập dàn ý hơn." },
        { tutor: 3, student: 1, subject: "Tin học", day: -3, rating: 5, comment: "Bài tập thực hành hay." },
        { tutor: 4, student: 2, subject: "Hoá học", day: -2, rating: 4, comment: "Tài liệu rõ ràng." },
      ];
      for (const [i, d] of done.entries()) {
        const tutor = profiles[d.tutor];
        const booking = await tx.booking.create({
          data: {
            studentId: studentIds[d.student],
            tutorProfileId: tutor.id,
            subjectId: subjectId(d.subject),
            status: "COMPLETED",
            hourlyRate: tutor.rate,
            startTime: vnTime(d.day, 18),
            endTime: vnTime(d.day, 19, 30),
            createdAt: vnTime(d.day - 2, 10),
          },
        });
        await tx.payment.create({
          data: {
            bookingId: booking.id,
            amount: Math.round(tutor.rate * 1.5),
            status: "PAID",
            providerRef: `DEMO-${i + 1}`,
            paidAt: vnTime(d.day - 1, 9),
          },
        });
        await tx.review.create({
          data: { bookingId: booking.id, studentId: studentIds[d.student], tutorProfileId: tutor.id, rating: d.rating, comment: d.comment },
        });
      }

      // Buổi sắp tới: một đã xác nhận (có tin nhắn), một đang chờ.
      const confirmed = await tx.booking.create({
        data: {
          studentId: studentIds[0],
          tutorProfileId: profiles[1].id,
          subjectId: subjectId("Tiếng Anh"),
          status: "CONFIRMED",
          hourlyRate: profiles[1].rate,
          startTime: vnTime(3, 18),
          endTime: vnTime(3, 19, 30),
        },
      });
      await tx.message.create({ data: { bookingId: confirmed.id, senderId: studentIds[0], content: "Chào thầy, buổi tới mình ôn phần Speaking Part 2 được không ạ?" } });
      await tx.message.create({ data: { bookingId: confirmed.id, senderId: profiles[1].userId, content: "Được em nhé. Em xem trước vài đề mẫu rồi mình luyện." } });
      await tx.booking.create({
        data: {
          studentId: studentIds[1],
          tutorProfileId: profiles[0].id,
          subjectId: subjectId("Toán học"),
          status: "PENDING",
          hourlyRate: profiles[0].rate,
          startTime: vnTime(5, 19),
          endTime: vnTime(5, 20),
        },
      });
    },
    { timeout: 60000 },
  );
  await repairDemoPayments();
  console.log(`Seeded demo data: ${tutors.length} tutors, ${students.length} students`);
}
