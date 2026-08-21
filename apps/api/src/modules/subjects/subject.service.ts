import { prisma } from "../../lib/prisma";

export async function listSubjects() {
  return prisma.subject.findMany({ orderBy: { name: "asc" } });
}
