import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

function getWeekStartUtcFromTurkeyIso(weekStartTurkeyIso: string): Date {
  const weekStartTurkey = new Date(weekStartTurkeyIso);
  if (Number.isNaN(weekStartTurkey.getTime())) {
    throw new Error("Invalid weekStartTurkey");
  }
  weekStartTurkey.setHours(0, 0, 0, 0);
  const weekStartUtc = new Date(weekStartTurkey.getTime() - 3 * 60 * 60 * 1000);
  return weekStartUtc;
}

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
  const { userId, weekStartTurkey } = body as { userId?: number; weekStartTurkey?: string };

  if (!userId || !weekStartTurkey) {
    return NextResponse.json({ message: "userId and weekStartTurkey required" }, { status: 400 });
  }

  let weekStartUtc: Date;
  try {
    weekStartUtc = getWeekStartUtcFromTurkeyIso(weekStartTurkey);
  } catch {
    return NextResponse.json({ message: "Invalid weekStartTurkey" }, { status: 400 });
  }

  await prisma.weekLock.upsert({
    where: {
      userId_weekStart: {
        userId,
        weekStart: weekStartUtc
      }
    },
    update: {
      locked: false,
      lockedAt: null
    },
    create: {
      userId,
      weekStart: weekStartUtc,
      locked: false,
      lockedAt: null
    }
  });

  return NextResponse.json({ ok: true });
}
