import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings, updateAppSettings } from "@/lib/db";
import { ensureDataDirs, getBrandingUploadsDir, resolveSafeFilePath } from "@/lib/paths";
import {
  decodeQrisFromImageBuffer,
  extractMerchantNameFromQris,
  isValidQrisPayload,
} from "@/lib/qris";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonError("Form upload tidak valid.");
  }

  const type = String(formData.get("type") || "");
  const file = formData.get("file");

  if (!["qris", "watermark-logo"].includes(type)) {
    return jsonError("Tipe upload harus 'qris' atau 'watermark-logo'.");
  }
  if (!(file instanceof File) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
    return jsonError("File gambar wajib dipilih (maksimal 10 MB).");
  }

  const rawBuf = Buffer.from(await file.arrayBuffer());
  let processedBuf: Buffer;
  try {
    const meta = await sharp(rawBuf).metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) {
      return jsonError("Format file harus JPG, PNG, atau WebP.");
    }
    processedBuf = await sharp(rawBuf)
      .rotate()
      .resize({
        width: type === "qris" ? 1200 : 800,
        height: type === "qris" ? 1600 : 800,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch {
    return jsonError("Gambar tidak valid atau rusak.");
  }

  ensureDataDirs();
  const current = getAppSettings();
  const filename = `${type}_${crypto.randomBytes(6).toString("hex")}.png`;
  const targetPath = path.join(getBrandingUploadsDir(), filename);
  await fs.promises.writeFile(targetPath, processedBuf);

  if (type === "qris") {
    // Cleanup old QRIS file
    if (current.qrisImagePath) {
      const oldPath = resolveSafeFilePath(getBrandingUploadsDir(), current.qrisImagePath);
      if (oldPath && fs.existsSync(oldPath)) fs.promises.unlink(oldPath).catch(() => {});
    }

    // Try auto-decoding QRIS EMVCo string so Dynamic QRIS works out-of-the-box!
    const decodedPayload = await decodeQrisFromImageBuffer(rawBuf);
    const validDecoded = decodedPayload && isValidQrisPayload(decodedPayload) ? decodedPayload : null;
    const merchantFromQr = validDecoded ? extractMerchantNameFromQris(validDecoded) : null;

    updateAppSettings({
      qrisImagePath: filename,
      ...(validDecoded ? { qrisRawPayload: validDecoded, qrisMode: "dynamic" } : {}),
      ...(merchantFromQr ? { qrisMerchantName: merchantFromQr } : {}),
    });

    return NextResponse.json({
      success: true,
      filename,
      decodedDynamicQris: Boolean(validDecoded),
      merchantName: merchantFromQr,
    });
  } else {
    // Watermark logo
    if (current.watermarkLogoPath) {
      const oldPath = resolveSafeFilePath(getBrandingUploadsDir(), current.watermarkLogoPath);
      if (oldPath && fs.existsSync(oldPath)) fs.promises.unlink(oldPath).catch(() => {});
    }

    updateAppSettings({ watermarkLogoPath: filename });
    return NextResponse.json({ success: true, filename });
  }
}
