import dns from "node:dns";
import { formatRupiah } from "./pricing";
import type { AppSettings, OrderRecord } from "./types";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore in restricted runtimes
}

const TELEGRAM_API_BASE = "https://api.telegram.org";

export function escapeTelegramHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function parseTelegramChatIds(raw: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    // Telegram chat IDs are numeric (positive for users, negative for groups/channels) or @channelusername
    if (/^-?\d+$/.test(trimmed) || /^@[a-zA-Z0-9_]{4,}$/.test(trimmed)) {
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

export function isTelegramInlineUrlAllowed(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1") {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function formatPaymentProofCaption(params: {
  order: OrderRecord;
  brandName: string;
  adminOrderUrl?: string | null;
}): string {
  const { order, brandName, adminOrderUrl } = params;
  const albumTitles = Array.from(
    new Set(order.items.map((i) => i.albumTitle?.trim()).filter(Boolean) as string[])
  );
  const albumSummary =
    albumTitles.length > 0 ? ` (${albumTitles.slice(0, 2).join(", ")}${albumTitles.length > 2 ? ", dll." : ""})` : "";

  const totalLine =
    order.uniqueCode > 0
      ? `<b>${escapeTelegramHtml(formatRupiah(order.totalAmount))}</b> <i>(kode unik +${order.uniqueCode})</i>`
      : `<b>${escapeTelegramHtml(formatRupiah(order.totalAmount))}</b>`;

  const lines: string[] = [
    `🔔 <b>Bukti Pembayaran Masuk — ${escapeTelegramHtml(brandName)}</b>`,
    "",
    `• <b>Kode Pesanan:</b> <code>${escapeTelegramHtml(order.orderCode)}</code>`,
    `• <b>Pemesan:</b> ${escapeTelegramHtml(order.buyerName)}`,
    `• <b>WhatsApp:</b> +${escapeTelegramHtml(order.buyerWhatsapp)}`,
    `• <b>Pesanan:</b> ${order.items.length} foto${escapeTelegramHtml(albumSummary)}`,
    `• <b>Total Tagihan:</b> ${totalLine}`,
  ];

  if (order.paymentSenderName || order.paymentMethodNote) {
    const sender = [order.paymentSenderName, order.paymentMethodNote ? `(${order.paymentMethodNote})` : ""]
      .filter(Boolean)
      .join(" ");
    lines.push(`• <b>Pengirim / Via:</b> ${escapeTelegramHtml(sender)}`);
  }

  if (order.buyerNote) {
    lines.push(`• <b>Catatan:</b> ${escapeTelegramHtml(order.buyerNote)}`);
  }

  if (adminOrderUrl) {
    lines.push("");
    lines.push(`🔗 Panel Verifikasi: ${escapeTelegramHtml(adminOrderUrl)}`);
  }

  const full = lines.join("\n");
  // Telegram sendPhoto caption limit is 1024 characters
  if (full.length <= 1020) return full;
  return `${full.slice(0, 1016)}...`;
}

export async function notifyTelegramPaymentProof(params: {
  order: OrderRecord;
  proofBuffer?: Buffer | null;
  settings: Pick<
    AppSettings,
    "telegramEnabled" | "telegramBotToken" | "telegramChatId" | "brandName" | "publicBaseUrl"
  >;
  fetchImpl?: typeof fetch;
}): Promise<{ sent: number; failed: number }> {
  const { order, proofBuffer, settings, fetchImpl = fetch } = params;
  if (!settings.telegramEnabled) return { sent: 0, failed: 0 };

  const token = settings.telegramBotToken?.trim();
  const chatIds = parseTelegramChatIds(settings.telegramChatId || "");
  if (!token || chatIds.length === 0) return { sent: 0, failed: 0 };

  const baseUrl = settings.publicBaseUrl?.trim().replace(/\/+$/, "") || "";
  const adminOrderUrl = baseUrl
    ? `${baseUrl}/admin/orders?focus=${encodeURIComponent(order.orderCode)}`
    : null;

  const caption = formatPaymentProofCaption({
    order,
    brandName: settings.brandName || "Kejepret",
    adminOrderUrl,
  });

  const replyMarkup =
    adminOrderUrl && isTelegramInlineUrlAllowed(adminOrderUrl)
      ? JSON.stringify({
          inline_keyboard: [[{ text: "🔍 Buka Panel Verifikasi Admin", url: adminOrderUrl }]],
        })
      : undefined;

  let sent = 0;
  let failed = 0;

  await Promise.all(
    chatIds.map(async (chatId) => {
      try {
        let delivered = false;

        if (proofBuffer && proofBuffer.length > 0) {
          const fd = new FormData();
          fd.append("chat_id", chatId);
          fd.append("caption", caption);
          fd.append("parse_mode", "HTML");
          if (replyMarkup) fd.append("reply_markup", replyMarkup);
          fd.append(
            "photo",
            new Blob([new Uint8Array(proofBuffer)], { type: "image/jpeg" }),
            `bukti_${order.orderCode}.jpg`
          );

          const photoRes = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/sendPhoto`, {
            method: "POST",
            body: fd,
            signal: AbortSignal.timeout(12_000),
          });
          if (photoRes.ok) {
            delivered = true;
          } else {
            const errText = await photoRes.text().catch(() => "");
            console.error("[telegram:sendPhoto]", chatId, photoRes.status, errText);
          }
        }

        // Fallback to plain HTML text message if sendPhoto wasn't used or failed
        if (!delivered) {
          const msgBody: Record<string, unknown> = {
            chat_id: chatId,
            text: caption,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          };
          if (replyMarkup) {
            msgBody.reply_markup = JSON.parse(replyMarkup);
          }
          const msgRes = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(msgBody),
            signal: AbortSignal.timeout(12_000),
          });
          if (msgRes.ok) {
            delivered = true;
          } else {
            const errText = await msgRes.text().catch(() => "");
            console.error("[telegram:sendMessage]", chatId, msgRes.status, errText);
          }
        }

        if (delivered) sent += 1;
        else failed += 1;
      } catch (err) {
        console.error("[telegram:notify]", chatId, err);
        failed += 1;
      }
    })
  );

  return { sent, failed };
}

export async function testTelegramBot(params: {
  botToken: string;
  chatId: string;
  brandName: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  botUsername: string | null;
  sentCount: number;
  error?: string;
}> {
  const { fetchImpl = fetch } = params;
  const token = params.botToken.trim();
  const chatIds = parseTelegramChatIds(params.chatId);

  if (!token) {
    return { ok: false, botUsername: null, sentCount: 0, error: "Bot Token belum diisi." };
  }
  if (chatIds.length === 0) {
    return {
      ok: false,
      botUsername: null,
      sentCount: 0,
      error: "Chat ID tidak valid. Isi angka ID (contoh: 123456789 atau -1001234567890).",
    };
  }

  try {
    const meRes = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/getMe`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const meJson = (await meRes.json()) as {
      ok?: boolean;
      result?: { username?: string };
      description?: string;
    };

    if (!meRes.ok || !meJson.ok) {
      return {
        ok: false,
        botUsername: null,
        sentCount: 0,
        error: `Bot Token ditolak Telegram: ${meJson.description || `HTTP ${meRes.status}`}`,
      };
    }

    const botUsername = meJson.result?.username ? `@${meJson.result.username}` : null;
    const text = [
      `✅ <b>Koneksi Bot Telegram ${escapeTelegramHtml(params.brandName)} Berhasil!</b>`,
      "",
      "Setiap ada konsumen yang mengunggah bukti pembayaran QRIS, foto bukti beserta rincian pesanan akan langsung dikirim ke chat ini.",
    ].join("\n");

    let sentCount = 0;
    const errors: string[] = [];

    for (const cid of chatIds) {
      const sendRes = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: cid,
          text,
          parse_mode: "HTML",
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const sendJson = (await sendRes.json()) as { ok?: boolean; description?: string };
      if (sendRes.ok && sendJson.ok) {
        sentCount += 1;
      } else {
        const desc = sendJson.description || `HTTP ${sendRes.status}`;
        errors.push(`Chat ${cid}: ${desc}`);
      }
    }

    if (sentCount === 0) {
      return {
        ok: false,
        botUsername,
        sentCount: 0,
        error: `Gagal kirim pesan (${errors.join("; ")}). Pastikan Anda sudah menekan /start di bot ${botUsername || "Anda"} atau memasukkan bot ke grup.`,
      };
    }

    return {
      ok: errors.length === 0,
      botUsername,
      sentCount,
      error: errors.length > 0 ? errors.join("; ") : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      botUsername: null,
      sentCount: 0,
      error: err instanceof Error ? err.message : "Gagal menghubungi API Telegram.",
    };
  }
}
