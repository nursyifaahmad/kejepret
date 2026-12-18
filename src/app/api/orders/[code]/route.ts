import { NextRequest, NextResponse } from "next/server";
import { getAppSettings, getOrderByCode } from "@/lib/db";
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
    return jsonError(
      "Akses ditolak. Gunakan link pesanan Anda atau verifikasi lewat halaman Cek Pesanan.",
      403
    );
  }

  const settings = getAppSettings();
  const unlocked = order.status === "VERIFIED";

  return NextResponse.json({
    order: {
      id: order.id,
      orderCode: order.orderCode,
      buyerName: order.buyerName,
      buyerWhatsapp: order.buyerWhatsapp,
      buyerNote: order.buyerNote,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      uniqueCode: order.uniqueCode,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      status: order.status,
      unlocked,
      hasProof: Boolean(order.paymentProofPath),
      paymentSenderName: order.paymentSenderName,
      paymentMethodNote: order.paymentMethodNote,
      paymentUploadedAt: order.paymentUploadedAt,
      verifiedAt: order.verifiedAt,
      rejectedReason: order.rejectedReason,
      downloadCount: order.downloadCount,
      createdAt: order.createdAt,
      items: order.items,
    },
    brand: {
      brandName: settings.brandName,
      adminWhatsapp: settings.adminWhatsapp,
      watermarkVersion: settings.watermarkVersion,
      qrisMode: settings.qrisMode,
      qrisMerchantName: settings.qrisMerchantName,
      qrisConfigured: Boolean(settings.qrisImagePath || settings.qrisRawPayload),
      paymentInstructions: settings.paymentInstructions,
      cashInstructions: settings.cashInstructions,
    },
  });
}
