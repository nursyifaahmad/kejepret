import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings, listOrders } from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";
import type { OrderStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set([
  "ALL",
  "PENDING_PAYMENT",
  "WAITING_VERIFICATION",
  "VERIFIED",
  "REJECTED",
]);

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const sp = req.nextUrl.searchParams;
  const rawStatus = (sp.get("status") || "ALL").toUpperCase();
  const status = (VALID_STATUSES.has(rawStatus) ? rawStatus : "ALL") as OrderStatus | "ALL";
  const search = sp.get("search") || "";
  const settings = getAppSettings();

  const orders = listOrders({ status, search, limit: 150 });
  return NextResponse.json({
    orders,
    publicBaseUrl: settings.publicBaseUrl,
    brandName: settings.brandName,
    watermarkVersion: settings.watermarkVersion,
  });
}
