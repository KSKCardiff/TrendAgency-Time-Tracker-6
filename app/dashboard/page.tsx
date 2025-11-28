import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import DashboardClient from "./DashboardClient";

function getTurkeyCurrentWeekStart(): Date {
  const nowUtc = new Date();
  const nowTurkeyMs = nowUtc.getTime() + 3 * 60 * 60 * 1000;
  const nowTurkey = new Date(nowTurkeyMs);
  const day = nowTurkey.getDay(); // 0 Sunday - 6 Saturday
  const diff = (day + 6) % 7; // days since Monday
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

  const daysTurkey: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStartTurkey);
    d.setDate(d.getDate() + i);
    daysTurkey.push(d);
  }

  return { weekStartTurkey, weekEndTurkey, weekStartUtc, weekEndUtc, daysTurkey };
}

function normaliseDateToTurkeyMonday(iso: string): Date | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function DashboardPage({
  searchParams
}: {
  searchParams?: { weekStart?: string };
}) {
  const cookieStore = cookies();
  const userIdRaw = cookieStore.get("userId")?.value;

  if (!userIdRaw) {
    redirect("/login");
  }

  const userId = Number(userIdRaw);
  if (!userId || Number.isNaN(userId)) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      assignments: {
        include: { project: true }
      }
    }
  });

  if (!user || !user.active) {
    redirect("/login");
  }

  const currentWeekStartTurkey = getTurkeyCurrentWeekStart();
  const previousWeekStartTurkey = new Date(currentWeekStartTurkey);
  previousWeekStartTurkey.setDate(previousWeekStartTurkey.getDate() - 7);

  const weekOptionsTurkey = [currentWeekStartTurkey, previousWeekStartTurkey].sort(
    (a, b) => b.getTime() - a.getTime()
  );

  let selectedWeekStartTurkey = currentWeekStartTurkey;

  if (searchParams?.weekStart) {
    const parsed = normaliseDateToTurkeyMonday(searchParams.weekStart);
    if (parsed) {
      const match = weekOptionsTurkey.find(
        (w) => w.toISOString().slice(0, 10) === parsed.toISOString().slice(0, 10)
      );
      if (match) {
        selectedWeekStartTurkey = match;
      }
    }
  }

  const { weekStartTurkey, weekEndTurkey, weekStartUtc, weekEndUtc, daysTurkey } =
    getWeekInfoFromTurkeyStart(selectedWeekStartTurkey);

  const projects = user.assignments
    .map((a) => a.project)
    .filter((p) => p.active);

  const dailyHours = await prisma.dailyHours.findMany({
    where: {
      userId: user.id,
      date: {
        gte: weekStartUtc,
        lt: weekEndUtc
      }
    }
  });

  const initialEntries = projects.map((p) => {
    const hoursPerDay = new Array<number>(7).fill(0);
    for (const dh of dailyHours) {
      if (dh.projectId !== p.id) continue;
      const dayIndex = Math.floor(
        (dh.date.getTime() - weekStartUtc.getTime()) / (24 * 60 * 60 * 1000)
      );
      if (dayIndex >= 0 && dayIndex < 7) {
        hoursPerDay[dayIndex] = dh.hours;
      }
    }
    return {
      projectId: p.id,
      projectName: p.name,
      hours: hoursPerDay
    };
  });

  const weekLock = await prisma.weekLock.findUnique({
    where: {
      userId_weekStart: {
        userId: user.id,
        weekStart: weekStartUtc
      }
    }
  });

  const locked = !!weekLock?.locked;

  const weekOptionsClient = weekOptionsTurkey.map((w) => ({
    weekStartTurkey: w.toISOString(),
    label: w.toISOString().slice(0, 10)
  }));

  return (
    <DashboardClient
      user={{ id: user.id, name: user.name, isAdmin: user.isAdmin }}
      weekStartTurkey={weekStartTurkey.toISOString()}
      weekEndTurkey={weekEndTurkey.toISOString()}
      daysTurkey={daysTurkey.map((d) => d.toISOString())}
      initialEntries={initialEntries}
      locked={locked}
      weekOptions={weekOptionsClient}
    />
  );
}
