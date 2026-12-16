import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  checkRateLimit,
  createAdminSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { getAdminPasswordHash } from "@/lib/db";
import { getClientIp, jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({
  password: z.string().min(1, "Masukkan password admin"),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-login:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return jsonError(
      `Terlalu banyak percobaan login. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Password wajib diisi.");
  }

  const storedHash = getAdminPasswordHash();
  if (!verifyPassword(parsed.data.password, storedHash)) {
    return jsonError("Password admin salah.", 401);
  }

  const token = createAdminSessionToken();
  const res = NextResponse.json({ success: true });
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return res;
}
