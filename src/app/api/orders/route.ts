import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { normalizeWhatsApp } from "@/lib/auth";
import {
  createOrder,
  getAlbumAsset,
  getAlbumById,
  getAppSettings,
} from "@/lib/db";
import { calculateAlbumPricing } from "@/lib/pricing";
import { jsonError } from "@/lib/server-helpers";
import { notifyTelegramCashOrder } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createOrderSchema = z.object({
  buyerName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(120),
  buyerWhatsapp: z
    .string()
    .trim()
    .min(8, "Nomor WhatsApp tidak valid")
    .max(25),
  buyerNote: z.string().trim().max(300).optional().default(""),
  paymentMethod: z.enum(["qris", "cash"]).optional().default("qris"),
  items: z
    .array(
      z.object({
        albumId: z.string().min(1),
        immichAssetId: z.string().min(1),
      })
    )
    .min(1, "Pilih minimal 1 foto untuk checkout")
    .max(500, "Maksimal 500 foto per pesanan"),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Data pesanan tidak valid.";
    return jsonError(firstIssue, 400);
  }

  const normalizedWa = normalizeWhatsApp(parsed.data.buyerWhatsapp);
  if (normalizedWa.length < 10 || normalizedWa.length > 16) {
    return jsonError("Format nomor WhatsApp tidak valid. Contoh: 081234567890", 400);
  }

  // Deduplicate selected photos and validate strictly against published DB albums & assets
  const seen = new Set<string>();
  const groupedByAlbum = new Map<
    string,
    Array<{ albumId: string; immichAssetId: string; photoNumber: number; unitPrice: number }>
  >();

  for (const rawItem of parsed.data.items) {
    const key = `${rawItem.albumId}:${rawItem.immichAssetId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const album = getAlbumById(rawItem.albumId);
    if (!album || !album.isPublished) {
      return jsonError("Salah satu album sudah tidak tersedia.", 400);
    }

    const asset = getAlbumAsset(album.id, rawItem.immichAssetId);
    if (!asset) {
      return jsonError("Salah satu foto tidak ditemukan dalam album terkait.", 400);
    }

    const list = groupedByAlbum.get(album.id) ?? [];
    list.push({
      albumId: album.id,
      immichAssetId: asset.immichAssetId,
      photoNumber: asset.photoNumber,
      unitPrice: album.pricePerPhoto,
    });
    groupedByAlbum.set(album.id, list);
  }

  // Authoritative server-side pricing calculation (anti-tampering)
  let subtotal = 0;
  let discountAmount = 0;
  const validatedItems: Array<{
    albumId: string;
    immichAssetId: string;
    photoNumber: number;
    unitPrice: number;
  }> = [];

  for (const [albumId, items] of groupedByAlbum.entries()) {
    const album = getAlbumById(albumId)!;
    const pricing = calculateAlbumPricing(
      items.length,
      album.pricePerPhoto,
      album.bundles,
      album.assetCount,
      album.allAlbumPrice
    );
    subtotal += pricing.regularSubtotal;
    discountAmount += pricing.discountAmount;
    validatedItems.push(...items);
  }

  const settings = getAppSettings();
  if (parsed.data.paymentMethod === "cash" && !settings.cashEnabled) {
    return jsonError("Metode pembayaran Cash / Tunai sedang tidak aktif.", 400);
  }

  const order = createOrder({
    buyerName: parsed.data.buyerName,
    buyerWhatsapp: normalizedWa,
    buyerNote: parsed.data.buyerNote,
    subtotal,
    discountAmount,
    useUniqueCode: settings.qrisUniqueCodeEnabled,
    paymentMethod: parsed.data.paymentMethod,
    items: validatedItems,
  });

  if (order.paymentMethod === "cash") {
    void notifyTelegramCashOrder({ order, settings }).catch((err) => {
      console.error("[telegram-cash-notify]", err);
    });
  }

  return NextResponse.json(
    {
      orderCode: order.orderCode,
      accessToken: order.accessToken,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      status: order.status,
      redirectUrl: `/order/${order.orderCode}?token=${order.accessToken}`,
    },
    { status: 201 }
  );
}
