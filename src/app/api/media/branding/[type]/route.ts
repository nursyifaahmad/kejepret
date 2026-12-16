import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getAppSettings } from "@/lib/db";
import { getBrandingUploadsDir, resolveSafeFilePath } from "@/lib/paths";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  const { type } = await context.params;
  const settings = getAppSettings();

  let filename = "";
  if (type === "qris") {
    filename = settings.qrisImagePath;
  } else if (type === "watermark-logo") {
    filename = settings.watermarkLogoPath;
  } else {
    return jsonError("Tipe media tidak dikenali.", 404);
  }

  if (!filename) {
    return jsonError("File belum dikonfigurasi.", 404);
  }

  const fullPath = resolveSafeFilePath(getBrandingUploadsDir(), filename);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return jsonError("File tidak ditemukan.", 404);
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
      ? "image/webp"
      : "image/jpeg";

  const buf = await fs.promises.readFile(fullPath);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=300",
    },
  });
}
