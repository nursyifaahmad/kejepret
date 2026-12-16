import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";
import type { WatermarkPattern } from "@/lib/types";
import { generateWatermarkSampleImage } from "@/lib/watermark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const s = getAppSettings();
  const sp = req.nextUrl.searchParams;
  const text = sp.get("text")?.trim() || s.watermarkText;
  const opacityRaw = Number(sp.get("opacity"));
  const opacity = Number.isFinite(opacityRaw)
    ? Math.min(75, Math.max(10, opacityRaw))
    : s.watermarkOpacity;
  const patternParam = sp.get("pattern") || s.watermarkPattern;
  const pattern: WatermarkPattern =
    patternParam === "diagonal" || patternParam === "center_diagonal" || patternParam === "grid"
      ? patternParam
      : s.watermarkPattern;

  const buf = await generateWatermarkSampleImage({
    text,
    opacity,
    pattern,
    logoPath: s.watermarkLogoPath,
    version: s.watermarkVersion,
  });

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "no-store",
    },
  });
}
