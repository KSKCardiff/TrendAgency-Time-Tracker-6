import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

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

  const daysTurkey: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStartTurkey);
    d.setDate(d.getDate() + i);
    d.setHours(0, 0, 0, 0);
    daysTurkey.push(d);
  }

  return { weekStartTurkey, weekEndTurkey, weekStartUtc, weekEndUtc, daysTurkey };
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
  const { weekStartTurkey: weekStartTurkeyIso, entries } = body as {
    weekStartTurkey?: string;
    entries?: { projectId: number; hours: number[] }[];
  };

  if (!weekStartTurkeyIso) {
    return NextResponse.json({ message: "weekStartTurkey required" }, { status: 400 });
  }

  if (!entries || !Array.isArray(entries)) {
    return NextResponse.json({ message: "entries array required" }, { status: 400 });
  }

  let weekInfo;
  try {
    weekInfo = getWeekInfoFromTurkeyStart(weekStartTurkeyIso);
  } catch {
    return NextResponse.json({ message: "Invalid weekStartTurkey" }, { status: 400 });
  }

  const { weekStartTurkey, weekStartUtc } = weekInfo;

  const existingLock = await prisma.weekLock.findUnique({
    where: {
      userId_weekStart: {
        userId,
        weekStart: weekStartUtc
      }
    }
  });

  if (existingLock?.locked) {
    return NextResponse.json(
      { message: "This week is locked. Only admin can change it." },
      { status: 403 }
    );
  }

  const dailyTotals = new Array<number>(7).fill(0);

  for (const e of entries) {
    if (typeof e.projectId !== "number" || !Array.isArray(e.hours) || e.hours.length !== 7) {
      return NextResponse.json(
        { message: "Each entry must have projectId and 7-element hours array" },
        { status: 400 }
      );
    }
    for (let i = 0; i < 7; i++) {
      const h = e.hours[i];
      if (typeof h !== "number" || !Number.isInteger(h) || h < 0) {
        return NextResponse.json(
          { message: "Hours must be non-negative integers" },
          { status: 400 }
        );
      }
      dailyTotals[i] += h;
    }
  }

  if (dailyTotals.some((t) => t > 24)) {
    return NextResponse.json(
      { message: "Daily total hours cannot be more than 24" },
      { status: 400 }
    );
  }

  const dayUtcDates: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const dTurkey = new Date(weekStartTurkey);
    dTurkey.setDate(dTurkey.getDate() + i);
    dTurkey.setHours(0, 0, 0, 0);
    const dUtc = new Date(dTurkey.getTime() - 3 * 60 * 60 * 1000);
    dayUtcDates.push(dUtc);
  }

  for (const e of entries) {
    for (let i = 0; i < 7; i++) {
      const hours = e.hours[i];
      const date = dayUtcDates[i];

      await prisma.dailyHours.upsert({
        where: {
          userId_projectId_date: {
            userId,
            projectId: e.projectId,
            date
          }
        },
        update: { hours },
        create: {
          userId,
          projectId: e.projectId,
          date,
          hours
        }
      });
    }
  }

  return NextResponse.json({ ok: true });
}
