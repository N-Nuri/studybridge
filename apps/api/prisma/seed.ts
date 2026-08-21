import { prisma } from "../src/lib/prisma";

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
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
