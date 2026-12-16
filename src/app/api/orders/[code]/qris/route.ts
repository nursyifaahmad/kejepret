import { NextRequest, NextResponse } from "next/server";
import { getAppSettings, getOrderByCode } from "@/lib/db";
import { generateOrderQrisPng } from "@/lib/qris";
import { authorizeOrderAccess, jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const order = getOrderByCode(code);
  if (!order) {
    return jsonError("Pesanan tidak ditemukan.", 404);
  }

  const auth = await authorizeOrderAccess(req, order);
  if (!auth.authorized) {
    return jsonError("Akses ditolak.", 403);
  }

  const settings = getAppSettings();
  const result = await generateOrderQrisPng({
    mode: settings.qrisMode,
    rawPayload: settings.qrisRawPayload,
    staticImagePath: settings.qrisImagePath,
    amount: order.totalAmount,
    merchantName: settings.qrisMerchantName,
    brandName: settings.brandName,
    orderCode: order.orderCode,
  });

  if (!result) {
    return jsonError("Gambar QRIS belum diunggah oleh Admin.", 404);
  }

  const isDownload = req.nextUrl.searchParams.get("download") === "1";
  const headers: Record<string, string> = {
    "Content-Type": "image/png",
    "Cache-Control": "no-store",
    "X-QRIS-Dynamic": result.isDynamic ? "true" : "false",
  };
  if (isDownload) {
    headers["Content-Disposition"] = `attachment; filename="QRIS_${order.orderCode}.png"`;
  }

  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers,
  });
}
