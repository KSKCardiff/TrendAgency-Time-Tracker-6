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
  const { projectId } = body as { projectId?: number };
  if (!projectId || typeof projectId !== "number") {
    return NextResponse.json({ message: "projectId required" }, { status: 400 });
  }

  const target = await prisma.project.findUnique({ where: { id: projectId } });
  if (!target) {
    return NextResponse.json({ message: "Project not found" }, { status: 404 });
  }

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { active: !target.active }
  });

  return NextResponse.json({ ok: true, active: updated.active });
}
