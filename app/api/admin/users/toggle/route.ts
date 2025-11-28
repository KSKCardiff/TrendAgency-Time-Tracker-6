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
  const { userId } = body as { userId?: number };
  if (!userId || typeof userId !== "number") {
    return NextResponse.json({ message: "userId required" }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    return NextResponse.json({ message: "User not found" }, { status: 404 });
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { active: !target.active }
  });

  return NextResponse.json({ ok: true, active: updated.active });
}
