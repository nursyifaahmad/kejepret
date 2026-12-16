import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  deleteOrder,
  getOrderById,
  rejectOrderPayment,
  verifyOrderPayment,
} from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actionSchema = z.object({
  action: z.enum(["verify", "reject"]),
  reason: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const { id } = await context.params;
  const existing = getOrderById(id);
  if (!existing) return jsonError("Pesanan tidak ditemukan.", 404);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Aksi tidak valid.");
  }

  if (parsed.data.action === "verify") {
    const updated = verifyOrderPayment(id);
    return NextResponse.json({ success: true, order: updated });
  } else {
    const updated = rejectOrderPayment(
      id,
      parsed.data.reason || "Bukti pembayaran belum sesuai. Mohon upload ulang bukti transfer yang jelas."
    );
    return NextResponse.json({ success: true, order: updated });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const { id } = await context.params;
  const deleted = deleteOrder(id);
  if (!deleted) return jsonError("Pesanan tidak ditemukan.", 404);
  return NextResponse.json({ success: true });
}
