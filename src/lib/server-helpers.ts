import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated, safeEqual } from "./auth";
import { getAppSettings } from "./db";
import type { ImmichAuthContext } from "./immich";
import type { AlbumRecord, OrderRecord } from "./types";

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    return fwd.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") || "local";
}

export function buildImmichContextForAlbum(album: AlbumRecord): ImmichAuthContext {
  const settings = getAppSettings();
  return {
    baseUrl: settings.immichBaseUrl,
    sourceType: album.sourceType,
    apiKey: settings.immichApiKey,
    shareKey: album.immichShareKey,
  };
}

export async function authorizeOrderAccess(
  req: NextRequest,
  order: OrderRecord
): Promise<{ authorized: boolean; isAdmin: boolean }> {
  const admin = await isAdminAuthenticated();
  if (admin) return { authorized: true, isAdmin: true };

  const tokenFromQuery = req.nextUrl.searchParams.get("token")?.trim() || "";
  const tokenFromHeader = req.headers.get("x-order-token")?.trim() || "";
  const candidate = tokenFromQuery || tokenFromHeader;
  if (candidate && safeEqual(candidate, order.accessToken)) {
    return { authorized: true, isAdmin: false };
  }
  return { authorized: false, isAdmin: false };
}

export function jsonError(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}
