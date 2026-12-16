import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dbOk = checkDbHealth();
    return NextResponse.json(
      {
        status: dbOk ? "ok" : "degraded",
        db: dbOk ? "ok" : "error",
        timestamp: new Date().toISOString(),
      },
      { status: dbOk ? 200 : 503 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        message: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 503 }
    );
  }
}
