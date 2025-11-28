import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

export async function POST(req: NextRequest) {
  const cookieStore = cookies();
  const adminIdRaw = cookieStore.get("userId")?.value;
  if (!adminIdRaw) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }
  const adminId = Number(adminIdRaw);
  if (!adminId || Number.isNaN(adminId)) {
    return NextResponse.json({ message: "Invalid user" }, { status: 401 });
  }

  const admin = await prisma.user.findUnique({ where: { id: adminId } });
  if (!admin || !admin.isAdmin || !admin.active) {
    return NextResponse.json({ message: "Not allowed" }, { status: 403 });
  }

  const body = await req.json();
  const { name, client } = body as { name?: string; client?: string | null };

  if (!name || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ message: "Project name required" }, { status: 400 });
  }

  const project = await prisma.project.create({
    data: {
      name: name.trim(),
      client: client && client.trim() ? client.trim() : null,
      active: true
    }
  });

  const users = await prisma.user.findMany({
    where: { active: true }
  });

  if (users.length > 0) {
    await prisma.userProject.createMany({
      data: users.map((u) => ({
        userId: u.id,
        projectId: project.id
      })),
      skipDuplicates: true
    });
  }

  return NextResponse.json({ ok: true, projectId: project.id });
}
