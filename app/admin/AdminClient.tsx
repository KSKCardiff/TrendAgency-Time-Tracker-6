"use client";

import { useMemo, useState, FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type SummaryRow = {
  userId: number;
  userName: string;
  projectId: number;
  projectName: string;
  hours: number[]; // length 7
};

type ProjectRow = {
  id: number;
  name: string;
  client: string | null;
  active: boolean;
};

type UserRow = {
  id: number;
  name: string;
  email: string;
  isAdmin: boolean;
  active: boolean;
};

type WeekOption = {
  weekStartTurkey: string;
  label: string;
};

type WeekLockRow = {
  userId: number;
  userName: string;
  locked: boolean;
};

function formatTurkeyWeekRange(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const formatter = new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit"
  });
  return `${formatter.format(start)} - ${formatter.format(end)}`;
}

function makeDayLabels(daysTurkey: string[]) {
  const formatter = new Intl.DateTimeFormat("tr-TR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit"
  });
  return daysTurkey.map((iso) => formatter.format(new Date(iso)));
}

export default function AdminClient({
  summary,
  projects,
  users,
  weekStartTurkey,
  weekEndTurkey,
  daysTurkey,
  weekOptions,
  weekLocks
}: {
  summary: SummaryRow[];
  projects: ProjectRow[];
  users: UserRow[];
  weekStartTurkey: string;
  weekEndTurkey: string;
  daysTurkey: string[];
  weekOptions: WeekOption[];
  weekLocks: WeekLockRow[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const weekLabel = formatTurkeyWeekRange(weekStartTurkey, weekEndTurkey);
  const dayLabels = makeDayLabels(daysTurkey);

  const rowWeeklyTotals = useMemo(
    () => summary.map((row) => row.hours.reduce((a, b) => a + b, 0)),
    [summary]
  );

  const dayTotals = useMemo(() => {
    const totals = new Array<number>(7).fill(0);
    for (const row of summary) {
      for (let i = 0; i < 7; i++) {
        totals[i] += row.hours[i] ?? 0;
      }
    }
    return totals;
  }, [summary]);

  const globalWeeklyTotal = useMemo(
    () => dayTotals.reduce((a, b) => a + b, 0),
    [dayTotals]
  );

  const userWeeklyTotals = useMemo(() => {
    const map = new Map<number, { userName: string; total: number }>();
    summary.forEach((row) => {
      const prev = map.get(row.userId) || { userName: row.userName, total: 0 };
      const plus = row.hours.reduce((a, b) => a + b, 0);
      prev.total += plus;
      map.set(row.userId, prev);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.userName.localeCompare(b.userName)
    );
  }, [summary]);

  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectClient, setNewProjectClient] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionOk, setActionOk] = useState<string | null>(null);

  const [editUserId, setEditUserId] = useState<number | "">("");
  const [editProjectId, setEditProjectId] = useState<number | "">("");
  const [editDayIndex, setEditDayIndex] = useState<number | "">("");
  const [editHours, setEditHours] = useState<string>("0");

  function resetMessages() {
    setActionError(null);
    setActionOk(null);
  }

  function handleWeekChange(newWeekIso: string) {
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.set("weekStart", newWeekIso.slice(0, 10));
    router.push(`/admin?${params.toString()}`);
  }

  async function toggleUserActive(id: number) {
    resetMessages();
    try {
      const res = await fetch("/api/admin/users/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: id })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.message || "Could not toggle user");
        return;
      }
      setActionOk("User updated");
      window.location.reload();
    } catch (e) {
      console.error(e);
      setActionError("Unexpected error");
    }
  }

  async function toggleProjectActive(id: number) {
    resetMessages();
    try {
      const res = await fetch("/api/admin/projects/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: id })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.message || "Could not toggle project");
        return;
      }
      setActionOk("Project updated");
      window.location.reload();
    } catch (e) {
      console.error(e);
      setActionError("Unexpected error");
    }
  }

  async function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    resetMessages();
    if (!newProjectName.trim()) {
      setActionError("Project name required");
      return;
    }
    try {
      const res = await fetch("/api/admin/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProjectName.trim(),
          client: newProjectClient.trim() || null
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.message || "Could not create project");
        return;
      }
      setActionOk("Project created");
      setNewProjectName("");
      setNewProjectClient("");
      window.location.reload();
    } catch (err) {
      console.error(err);
      setActionError("Unexpected error");
    }
  }

  async function handleCorrection(e: FormEvent) {
    e.preventDefault();
    resetMessages();
    if (editUserId === "" || editProjectId === "" || editDayIndex === "") {
      setActionError("Please select user, project and day");
      return;
    }
    const hoursInt = parseInt(editHours, 10);
    if (!Number.isInteger(hoursInt) || hoursInt < 0 || hoursInt > 24) {
      setActionError("Hours must be between 0 and 24");
      return;
    }

    try {
      const res = await fetch("/api/admin/hours/set", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editUserId,
          projectId: editProjectId,
          dayIndex: editDayIndex,
          hours: hoursInt,
          weekStartTurkey
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.message || "Could not update hours");
        return;
      }
      setActionOk("Hours updated");
      window.location.reload();
    } catch (err) {
      console.error(err);
      setActionError("Unexpected error");
    }
  }

  async function handleUnlockWeek(userId: number) {
    resetMessages();
    try {
      const res = await fetch("/api/admin/hours/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          weekStartTurkey
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.message || "Could not unlock week");
        return;
      }
      setActionOk("Week unlocked for this user");
      window.location.reload();
    } catch (err) {
      console.error(err);
      setActionError("Unexpected error");
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Admin view</h1>
          <p className="text-sm text-slate-600">
            Weekly daily hours per user & project (Turkey week).
          </p>
          <p className="text-xs text-slate-500">
            Week: {weekLabel}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Week</label>
            <select
              value={weekStartTurkey}
              onChange={(e) => handleWeekChange(e.target.value)}
            >
              {weekOptions.map((w) => (
                <option key={w.weekStartTurkey} value={w.weekStartTurkey}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 items-center">
            <a
              href="/api/admin/export/weekly"
              className="chip-link bg-slate-800 text-white"
            >
              Download daily CSV
            </a>
            <a
              href="/api/admin/export/user-totals"
              className="chip-link bg-white text-slate-900 border border-slate-300"
            >
              Download weekly user totals
            </a>
          </div>
        </div>
      </header>

      {actionError && <p className="text-sm text-red-600">{actionError}</p>}
      {actionOk && <p className="text-sm text-green-600">{actionOk}</p>}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Daily hours summary</h2>
        {summary.length === 0 ? (
          <p className="text-sm text-slate-600">
            No hours entered for this week yet.
          </p>
        ) : (
          <table className="text-sm bg-white rounded-xl shadow overflow-hidden">
            <thead className="bg-slate-50 border-b">
              <tr className="text-left text-slate-500">
                <th className="py-2 px-3">User</th>
                <th className="py-2 px-3">Project</th>
                {dayLabels.map((label, i) => (
                  <th key={i} className="py-2 px-3 text-center">
                    {label}
                  </th>
                ))}
                <th className="py-2 px-3 text-center">Weekly total</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((row, idx) => (
                <tr key={`${row.userId}-${row.projectId}`} className="border-b last:border-0">
                  <td className="py-2 px-3">{row.userName}</td>
                  <td className="py-2 px-3">{row.projectName}</td>
                  {row.hours.map((h, i) => (
                    <td key={i} className="py-2 px-3 text-center">
                      {h}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-center font-medium">
                    {rowWeeklyTotals[idx]}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t">
              <tr>
                <td className="py-2 px-3 text-sm text-slate-600" colSpan={2}>
                  Total per day
                </td>
                {dayTotals.map((t, i) => (
                  <td
                    key={i}
                    className="py-2 px-3 text-center text-sm text-slate-700"
                  >
                    {t}
                  </td>
                ))}
                <td className="py-2 px-3 text-center text-sm text-slate-700">
                  {globalWeeklyTotal}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Weekly totals per user</h2>
        {userWeeklyTotals.length === 0 ? (
          <p className="text-sm text-slate-600">
            No data yet.
          </p>
        ) : (
          <table className="text-sm bg-white rounded-xl shadow overflow-hidden">
            <thead className="bg-slate-50 border-b">
              <tr className="text-left text-slate-500">
                <th className="py-2 px-3">User</th>
                <th className="py-2 px-3 text-center">Total hours this week</th>
              </tr>
            </thead>
            <tbody>
              {userWeeklyTotals.map((u) => (
                <tr key={u.userName} className="border-b last:border-0">
                  <td className="py-2 px-3">{u.userName}</td>
                  <td className="py-2 px-3 text-center">{u.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Manual correction (selected week)</h2>
        <p className="text-xs text-slate-500">
          Change a specific user + project + day for the selected week. Daily total (all projects) for that user
          will still be limited to 24 hours.
        </p>
        <form onSubmit={handleCorrection} className="bg-white rounded-xl shadow p-4 space-y-3">
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">User</label>
              <select
                value={editUserId === "" ? "" : String(editUserId)}
                onChange={(e) =>
                  setEditUserId(e.target.value ? Number(e.target.value) : "")
                }
              >
                <option value="">Select user</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">Project</label>
              <select
                value={editProjectId === "" ? "" : String(editProjectId)}
                onChange={(e) =>
                  setEditProjectId(e.target.value ? Number(e.target.value) : "")
                }
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">Day</label>
              <select
                value={editDayIndex === "" ? "" : String(editDayIndex)}
                onChange={(e) =>
                  setEditDayIndex(e.target.value ? Number(e.target.value) : "")
                }
              >
                <option value="">Select day</option>
                {dayLabels.map((label, i) => (
                  <option key={i} value={i}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Hours</label>
              <input
                type="number"
                min={0}
                max={24}
                step={1}
                value={editHours}
                onChange={(e) => setEditHours(e.target.value)}
                style={{ width: "4rem" }}
              />
            </div>
            <div>
              <button type="submit" className="btn-primary">
                Save correction
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Week locks (selected week)</h2>
        <p className="text-xs text-slate-500">
          Shows which users have locked this week. You can unlock a week if someone locked it by mistake.
        </p>
        <table className="w-full text-sm bg-white rounded-xl shadow overflow-hidden">
          <thead className="bg-slate-50 border-b">
            <tr className="text-left text-slate-500">
              <th className="py-2 px-3">User</th>
              <th className="py-2 px-3">Lock status</th>
              <th className="py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const lock = weekLocks.find((wl) => wl.userId === u.id);
              const locked = !!lock && lock.locked;
              return (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="py-2 px-3">{u.name}</td>
                  <td className="py-2 px-3">
                    {locked ? (
                      <span className="text-green-600">Locked</span>
                    ) : (
                      <span className="text-slate-500">Unlocked</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {locked && (
                      <button
                        type="button"
                        onClick={() => handleUnlockWeek(u.id)}
                        className="btn-secondary"
                      >
                        Unlock
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Projects</h2>
        <form onSubmit={handleCreateProject} className="bg-white rounded-xl shadow p-4 space-y-3">
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">New project name</label>
              <input
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="Project name"
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">Client (optional)</label>
              <input
                value={newProjectClient}
                onChange={(e) => setNewProjectClient(e.target.value)}
                placeholder="Client name"
              />
            </div>
            <div className="flex items-end">
              <button type="submit" className="btn-primary">
                Add project
              </button>
            </div>
          </div>
        </form>
        <table className="w-full text-sm bg-white rounded-xl shadow overflow-hidden">
          <thead className="bg-slate-50 border-b">
            <tr className="text-left text-slate-500">
              <th className="py-2 px-3">Name</th>
              <th className="py-2 px-3">Client</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="py-2 px-3">{p.name}</td>
                <td className="py-2 px-3">{p.client || "-"}</td>
                <td className="py-2 px-3">
                  {p.active ? (
                    <span className="text-green-600">Active</span>
                  ) : (
                    <span className="text-slate-500">Inactive</span>
                  )}
                </td>
                <td className="py-2 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleProjectActive(p.id)}
                    className="btn-secondary"
                  >
                    {p.active ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Users</h2>
        <table className="w-full text-sm bg-white rounded-xl shadow overflow-hidden">
          <thead className="bg-slate-50 border-b">
            <tr className="text-left text-slate-500">
              <th className="py-2 px-3">Name</th>
              <th className="py-2 px-3">Email</th>
              <th className="py-2 px-3">Role</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="py-2 px-3">{u.name}</td>
                <td className="py-2 px-3">{u.email}</td>
                <td className="py-2 px-3">{u.isAdmin ? "Admin" : "User"}</td>
                <td className="py-2 px-3">
                  {u.active ? (
                    <span className="text-green-600">Active</span>
                  ) : (
                    <span className="text-slate-500">Inactive</span>
                  )}
                </td>
                <td className="py-2 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleUserActive(u.id)}
                    className="btn-secondary"
                  >
                    {u.active ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
