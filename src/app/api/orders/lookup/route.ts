import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth";
import { getOrderByCode } from "@/lib/db";
import { getClientIp, jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const lookupSchema = z.object({
  orderCode: z.string().trim().min(4, "Masukkan Kode Pesanan"),
  whatsappLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Masukkan 4 digit terakhir nomor WhatsApp Anda"),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`lookup:${ip}`, 20, 60_000);
  if (!limit.allowed) {
    return jsonError(
      `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Data pencarian tidak valid.");
  }

  const order = getOrderByCode(parsed.data.orderCode);
  if (!order) {
    return jsonError("Pesanan tidak ditemukan atau 4 digit terakhir WhatsApp tidak cocok.", 404);
  }

  const digits = order.buyerWhatsapp.replace(/\D/g, "");
  if (!digits.endsWith(parsed.data.whatsappLast4)) {
    return jsonError("Pesanan tidak ditemukan atau 4 digit terakhir WhatsApp tidak cocok.", 404);
  }

  return NextResponse.json({
    orderCode: order.orderCode,
    accessToken: order.accessToken,
    status: order.status,
    redirectUrl: `/order/${order.orderCode}?token=${order.accessToken}`,
  });
}
