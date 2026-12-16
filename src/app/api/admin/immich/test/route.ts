import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/db";
import { testImmichConnection } from "@/lib/immich";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  let body: { baseUrl?: string; apiKey?: string } = {};
  try {
    body = (await req.json()) as { baseUrl?: string; apiKey?: string };
  } catch {
    // use saved settings
  }

  const saved = getAppSettings();
  const baseUrl = body.baseUrl?.trim() || saved.immichBaseUrl;
  const apiKey = body.apiKey !== undefined && body.apiKey.trim() !== ""
    ? body.apiKey.trim()
    : saved.immichApiKey;

  const result = await testImmichConnection(baseUrl, apiKey);
  return NextResponse.json(result);
}
