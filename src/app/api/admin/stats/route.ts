import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAdminStats, getAppSettings, listOrders } from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const stats = getAdminStats();
  const waitingOrders = listOrders({ status: "WAITING_VERIFICATION", limit: 15 });
  const settings = getAppSettings();

  return NextResponse.json({
    stats,
    waitingOrders,
    setupChecklist: {
      hasQris: Boolean(settings.qrisImagePath || settings.qrisRawPayload),
      hasImmichApiKey: Boolean(settings.immichApiKey),
      hasAdminWhatsapp: Boolean(settings.adminWhatsapp),
      hasAlbums: stats.totalAlbums > 0,
    },
    publicBaseUrl: settings.publicBaseUrl,
    brandName: settings.brandName,
  });
}
