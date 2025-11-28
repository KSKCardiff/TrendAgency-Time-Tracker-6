import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import AdminClient from "./AdminClient";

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

export default async function AdminPage({
  searchParams
}: {
  searchParams?: { weekStart?: string };
}) {
  const cookieStore = cookies();
  const userIdRaw = cookieStore.get("userId")?.value;
  if (!userIdRaw) redirect("/login");
  const userId = Number(userIdRaw);
  if (!userId || Number.isNaN(userId)) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!user || !user.isAdmin || !user.active) {
    redirect("/dashboard");
  }

  const currentWeekStartTurkey = getTurkeyCurrentWeekStart();

  // Admin için son 8 hafta seçilebilir olsun
  const weekOptionsTurkey: Date[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(currentWeekStartTurkey);
    d.setDate(d.getDate() - i * 7);
    weekOptionsTurkey.push(d);
  }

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

  const { weekStartUtc, weekEndUtc, weekStartTurkey, weekEndTurkey, daysTurkey } =
    getWeekInfoFromTurkeyStart(selectedWeekStartTurkey);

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
      { userId: "asc" },
      { projectId: "asc" },
      { date: "asc" }
    ]
  });

  type SummaryRow = {
    userId: number;
    userName: string;
    projectId: number;
    projectName: string;
    hours: number[];
  };

  const summaryMap = new Map<string, SummaryRow>();
  const dayMs = 24 * 60 * 60 * 1000;

  for (const dh of dailyHours) {
    const diffMs = dh.date.getTime() - weekStartUtc.getTime();
    const dayIndex = Math.floor(diffMs / dayMs);
    if (dayIndex < 0 || dayIndex > 6) continue;

    const key = `${dh.userId}-${dh.projectId}`;
    let row = summaryMap.get(key);
    if (!row) {
      row = {
        userId: dh.userId,
        userName: dh.user.name,
        projectId: dh.projectId,
        projectName: dh.project.name,
        hours: new Array<number>(7).fill(0)
      };
      summaryMap.set(key, row);
    }
    row.hours[dayIndex] = dh.hours;
  }

  const summary = Array.from(summaryMap.values());

  const projects = await prisma.project.findMany({
    orderBy: { name: "asc" }
  });

  const users = await prisma.user.findMany({
    orderBy: { name: "asc" }
  });

  const weekLocks = await prisma.weekLock.findMany({
    where: {
      weekStart: weekStartUtc
    },
    include: {
      user: true
    }
  });

  const weekOptionsClient = weekOptionsTurkey.map((w) => ({
    weekStartTurkey: w.toISOString(),
    label: w.toISOString().slice(0, 10)
  }));

  return (
    <AdminClient
      summary={summary}
      projects={projects}
      users={users}
      weekStartTurkey={weekStartTurkey.toISOString()}
      weekEndTurkey={weekEndTurkey.toISOString()}
      daysTurkey={daysTurkey.map((d) => d.toISOString())}
      weekOptions={weekOptionsClient}
      weekLocks={weekLocks.map((wl) => ({
        userId: wl.userId,
        userName: wl.user.name,
        locked: wl.locked
      }))}
    />
  );
}
