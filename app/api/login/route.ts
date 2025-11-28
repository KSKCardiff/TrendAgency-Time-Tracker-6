import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { email, password } = body as { email?: string; password?: string };

  if (!email || !password) {
    return NextResponse.json({ message: "Email and password required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email }
  });

  if (!user || user.password !== password) {
    return NextResponse.json({ message: "Invalid credentials" }, { status: 401 });
  }

  if (!user.active) {
    return NextResponse.json({ message: "User is inactive" }, { status: 403 });
  }

  const cookieStore = cookies();
  cookieStore.set("userId", String(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/"
  });

  return NextResponse.json({ ok: true });
}
