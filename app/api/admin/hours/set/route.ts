import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

function getWeekInfoFromTurkeyStart(weekStartTurkeyIso: string) {
  const weekStartTurkey = new Date(weekStartTurkeyIso);
  if (Number.isNaN(weekStartTurkey.getTime())) {
    throw new Error("Invalid weekStartTurkey");
  }
  weekStartTurkey.setHours(0, 0, 0, 0);
  const weekEndTurkey = new Date(weekStartTurkey);
  weekEndTurkey.setDate(weekEndTurkey.getDate() + 7);
  const weekStartUtc = new Date(weekStartTurkey.getTime() - 3 * 60 * 60 * 1000);
  const weekEndUtc = new Date(weekEndTurkey.getTime() - 3 * 60 * 60 * 1000);
  return { weekStartTurkey, weekStartUtc, weekEndUtc };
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
  const { userId, projectId, dayIndex, hours, weekStartTurkey: weekStartTurkeyIso } =
    body as {
      userId?: number;
      projectId?: number;
      dayIndex?: number;
      hours?: number;
      weekStartTurkey?: string;
    };

  if (
    !userId ||
    !projectId ||
    typeof dayIndex !== "number" ||
    typeof hours !== "number" ||
    !weekStartTurkeyIso
  ) {
    return NextResponse.json(
      { message: "userId, projectId, dayIndex, hours, weekStartTurkey required" },
      { status: 400 }
    );
  }

  if (!Number.isInteger(hours) || hours < 0 || hours > 24) {
    return NextResponse.json({ message: "Hours must be between 0 and 24" }, { status: 400 });
  }

  let weekInfo;
  try {
    weekInfo = getWeekInfoFromTurkeyStart(weekStartTurkeyIso);
  } catch {
    return NextResponse.json({ message: "Invalid weekStartTurkey" }, { status: 400 });
  }

  const { weekStartTurkey, weekStartUtc, weekEndUtc } = weekInfo;

  if (dayIndex < 0 || dayIndex > 6) {
    return NextResponse.json({ message: "Invalid day index" }, { status: 400 });
  }

  const dTurkey = new Date(weekStartTurkey);
  dTurkey.setDate(dTurkey.getDate() + dayIndex);
  dTurkey.setHours(0, 0, 0, 0);
  const date = new Date(dTurkey.getTime() - 3 * 60 * 60 * 1000);

  const sameUserWeekRecords = await prisma.dailyHours.findMany({
    where: {
      userId,
      date: {
        gte: weekStartUtc,
        lt: weekEndUtc
      }
    }
  });

  let otherTotal = 0;
  for (const rec of sameUserWeekRecords) {
    const sameDay =
      rec.date.getTime() === date.getTime();
    if (sameDay && rec.projectId !== projectId) {
      otherTotal += rec.hours;
    }
  }

  const newDailyTotal = otherTotal + hours;
  if (newDailyTotal > 24) {
    return NextResponse.json(
      { message: "Daily total hours for this user would be more than 24" },
      { status: 400 }
    );
  }

  await prisma.dailyHours.upsert({
    where: {
      userId_projectId_date: {
        userId,
        projectId,
        date
      }
    },
    update: { hours },
    create: {
      userId,
      projectId,
      date,
      hours
    }
  });

  return NextResponse.json({ ok: true });
}
