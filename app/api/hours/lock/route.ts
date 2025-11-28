import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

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
  const userIdRaw = cookieStore.get("userId")?.value;

  if (!userIdRaw) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  const userId = Number(userIdRaw);
  if (!userId || Number.isNaN(userId)) {
    return NextResponse.json({ message: "Invalid user" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) {
    return NextResponse.json({ message: "User inactive" }, { status: 403 });
  }

  const body = await req.json();
  const { weekStartTurkey } = body as { weekStartTurkey?: string };

  if (!weekStartTurkey) {
    return NextResponse.json({ message: "weekStartTurkey required" }, { status: 400 });
  }

  let weekStartUtc: Date;
  try {
    weekStartUtc = getWeekStartUtcFromTurkeyIso(weekStartTurkey);
  } catch {
    return NextResponse.json({ message: "Invalid weekStartTurkey" }, { status: 400 });
  }

  const existing = await prisma.weekLock.findUnique({
    where: {
      userId_weekStart: {
        userId,
        weekStart: weekStartUtc
      }
    }
  });

  if (existing?.locked) {
    return NextResponse.json({ ok: true, locked: true });
  }

  await prisma.weekLock.upsert({
    where: {
      userId_weekStart: {
        userId,
        weekStart: weekStartUtc
      }
    },
    update: {
      locked: true,
      lockedAt: new Date()
    },
    create: {
      userId,
      weekStart: weekStartUtc,
      locked: true,
      lockedAt: new Date()
    }
  });

  return NextResponse.json({ ok: true, locked: true });
}
