import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

function getTurkeyCurrentWeekStart(): Date {
  const nowUtc = new Date();
  const nowTurkeyMs = nowUtc.getTime() + 3 * 60 * 60 * 1000;
  const nowTurkey = new Date(nowTurkeyMs);
  const day = nowTurkey.getDay();
  const diff = (day + 6) % 7;
  const weekStartTurkey = new Date(nowTurkey);
  weekStartTurkey.setDate(weekStartTurkey.getDate() - diff);
  weekStartTurkey.setHours(0, 0, 0, 0);
  return weekStartTurkey;
}

function getWeekInfoFromTurkeyStart(weekStartTurkey: Date) {
  const weekEndTurkey = new Date(weekStartTurkey);
  weekEndTurkey.setDate(weekEndTurkey.getDate() + 7);
  const weekStartUtc = new Date(weekStartTurkey.getTime() - 3 * 60 * 60 * 1000);
  const weekEndUtc = new Date(weekEndTurkey.getTime() - 3 * 60 * 60 * 1000);
  return { weekStartTurkey, weekStartUtc, weekEndUtc };
}

export async function GET(req: NextRequest) {
  const cookieStore = cookies();
  const userIdRaw = cookieStore.get("userId")?.value;
  if (!userIdRaw) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }
  const adminId = Number(userIdRaw);
  if (!adminId || Number.isNaN(adminId)) {
    return NextResponse.json({ message: "Invalid user" }, { status: 401 });
  }

  const admin = await prisma.user.findUnique({ where: { id: adminId } });
  if (!admin || !admin.isAdmin || !admin.active) {
    return NextResponse.json({ message: "Not allowed" }, { status: 403 });
  }

  const url = new URL(req.url);
  const weekStartParam = url.searchParams.get("weekStart");

  let weekStartTurkey: Date;
  if (weekStartParam) {
    const d = new Date(weekStartParam);
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ message: "Invalid weekStart param" }, { status: 400 });
    }
    d.setHours(0, 0, 0, 0);
    weekStartTurkey = d;
  } else {
    weekStartTurkey = getTurkeyCurrentWeekStart();
  }

  const { weekStartUtc, weekEndUtc } = getWeekInfoFromTurkeyStart(weekStartTurkey);

  const dailyHours = await prisma.dailyHours.findMany({
    where: {
      date: {
        gte: weekStartUtc,
        lt: weekEndUtc
      }
    },
    include: {
      user: true,
      project: true
    },
    orderBy: [
      { date: "asc" },
      { userId: "asc" },
      { projectId: "asc" }
    ]
  });

  const lines: string[] = [];
  lines.push("WeekStart_TR,Date_TR,User,Project,Hours");

  const weekLabel = weekStartTurkey.toISOString().slice(0, 10);

  for (const dh of dailyHours) {
    const dateTurkey = new Date(dh.date.getTime() + 3 * 60 * 60 * 1000);
    dateTurkey.setHours(0, 0, 0, 0);
    const dateLabel = dateTurkey.toISOString().slice(0, 10);

    const safeUser = dh.user.name.replace(/,/g, " ");
    const safeProject = dh.project.name.replace(/,/g, " ");

    lines.push(`${weekLabel},${dateLabel},${safeUser},${safeProject},${dh.hours}`);
  }

  const csv = lines.join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="trendagency-daily-hours-week-${weekLabel}.csv"`
    }
  });
}
