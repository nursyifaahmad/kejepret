import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { attachPaymentProof, getAppSettings, getOrderByCode } from "@/lib/db";
import { ensureDataDirs, getProofUploadsDir, resolveSafeFilePath } from "@/lib/paths";
import { authorizeOrderAccess, jsonError } from "@/lib/server-helpers";
import { notifyTelegramPaymentProof } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const order = getOrderByCode(code);
  if (!order) return jsonError("Pesanan tidak ditemukan.", 404);

  const auth = await authorizeOrderAccess(req, order);
  if (!auth.authorized) return jsonError("Akses ditolak.", 403);

  if (!order.paymentProofPath) {
    return jsonError("Bukti pembayaran belum diunggah.", 404);
  }

  const fullPath = resolveSafeFilePath(getProofUploadsDir(), order.paymentProofPath);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return jsonError("File bukti pembayaran tidak ditemukan.", 404);
  }

  const buf = await fs.promises.readFile(fullPath);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const order = getOrderByCode(code);
  if (!order) return jsonError("Pesanan tidak ditemukan.", 404);

  const auth = await authorizeOrderAccess(req, order);
  if (!auth.authorized) return jsonError("Akses ditolak.", 403);

  if (order.status === "VERIFIED") {
    return jsonError("Pesanan ini sudah terverifikasi.", 400);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonError("Form upload tidak valid.", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return jsonError("Pilih gambar bukti transfer terlebih dahulu.", 400);
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return jsonError("Ukuran file bukti bayar maksimal 10 MB.", 400);
  }

  const senderName = String(formData.get("senderName") || "").trim().slice(0, 120);
  const methodNote = String(formData.get("methodNote") || "").trim().slice(0, 80);

  const rawBuf = Buffer.from(await file.arrayBuffer());

  // Validate real raster image via sharp and safely re-encode (strips scripts/EXIF)
  let safeJpeg: Buffer;
  try {
    const meta = await sharp(rawBuf).metadata();
    if (!meta.format || !["jpeg", "png", "webp", "heif", "gif", "tiff"].includes(meta.format)) {
      return jsonError("Format file harus berupa gambar (JPG, PNG, atau WebP).", 400);
    }
    safeJpeg = await sharp(rawBuf)
      .rotate()
      .resize({ width: 1600, height: 2400, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer();
  } catch {
    return jsonError("File tidak dikenali sebagai gambar yang valid.", 400);
  }

  ensureDataDirs();
  const filename = `${order.orderCode}_${crypto.randomBytes(6).toString("hex")}.jpg`;
  const targetPath = path.join(getProofUploadsDir(), filename);
  await fs.promises.writeFile(targetPath, safeJpeg);

  // Remove previous proof file if buyer re-uploaded
  if (order.paymentProofPath) {
    const oldPath = resolveSafeFilePath(getProofUploadsDir(), order.paymentProofPath);
    if (oldPath && fs.existsSync(oldPath)) {
      fs.promises.unlink(oldPath).catch(() => {});
    }
  }

  const updated = attachPaymentProof({
    orderId: order.id,
    proofFilename: filename,
    senderName,
    methodNote,
  });

  if (updated) {
    // Non-blocking Telegram notification with the uploaded payment receipt image
    void notifyTelegramPaymentProof({
      order: updated,
      proofBuffer: safeJpeg,
      settings: getAppSettings(),
    }).catch((err) => {
      console.error("[telegram-proof-notify]", err);
    });
  }

  return NextResponse.json({
    success: true,
    status: updated?.status,
    paymentUploadedAt: updated?.paymentUploadedAt,
  });
}
