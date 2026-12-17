import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";
import { testTelegramBot } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  let body: { botToken?: string; chatId?: string } = {};
  try {
    body = (await req.json()) as { botToken?: string; chatId?: string };
  } catch {
    // fallback to saved settings
  }

  const saved = getAppSettings();
  const botToken =
    body.botToken !== undefined && body.botToken.trim() !== ""
      ? body.botToken.trim()
      : saved.telegramBotToken;
  const chatId =
    body.chatId !== undefined && body.chatId.trim() !== ""
      ? body.chatId.trim()
      : saved.telegramChatId;

  const result = await testTelegramBot({
    botToken,
    chatId,
    brandName: saved.brandName,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
