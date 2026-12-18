import crypto from "node:crypto";
import dns from "node:dns";
import https from "node:https";
import { formatRupiah } from "./pricing";
import type { AppSettings, OrderRecord } from "./types";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore in restricted runtimes
}

const TELEGRAM_API_HOST = "api.telegram.org";
const TELEGRAM_API_BASE = `https://${TELEGRAM_API_HOST}`;
const DEFAULT_TIMEOUT_MS = 20_000;

interface SimpleHttpResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
}

/**
 * Sends a clean IPv4-only HTTPS request to api.telegram.org without socket keep-alive pooling.
 * Prevents Docker IPv6 blackholes and stale half-open keep-alive timeouts common with undici fetch.
 */
function telegramHttpsPost(params: {
  path: string;
  method: "GET" | "POST";
  headers?: Record<string, string>;
  body?: Buffer;
  timeoutMs?: number;
}): Promise<SimpleHttpResponse> {
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: TELEGRAM_API_HOST,
        port: 443,
        path: params.path,
        method: params.method,
        family: 4,
        agent: false, // fresh connection avoids dead idle keep-alive sockets
        headers: {
          Connection: "close",
          ...(params.headers ?? {}),
          ...(params.body ? { "Content-Length": String(params.body.length) } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on("end", () => {
          const status = res.statusCode ?? 500;
          const rawText = Buffer.concat(chunks).toString("utf8");
          resolve({
            ok: status >= 200 && status < 300,
            status,
            text: async () => rawText,
            json: async () => JSON.parse(rawText),
          });
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Telegram API timeout (${Math.round(timeoutMs / 1000)}s)`));
    });

    req.on("error", (err) => reject(err));

    if (params.body) {
      req.write(params.body);
    }
    req.end();
  });
}

async function telegramRequestWithRetry(params: {
  path: string;
  method: "GET" | "POST";
  headers?: Record<string, string>;
  body?: Buffer;
  timeoutMs?: number;
}): Promise<SimpleHttpResponse> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await telegramHttpsPost(params);
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastErr;
}

function buildMultipartFormData(
  fields: Record<string, string>,
  file?: { fieldName: string; filename: string; contentType: string; data: Buffer }
): { body: Buffer; contentType: string } {
  const boundary = `----KejepretBoundary${crypto.randomBytes(12).toString("hex")}`;
  const parts: Buffer[] = [];

  for (const [key, val] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`,
        "utf8"
      )
    );
  }

  if (file) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
        "utf8"
      )
    );
    parts.push(file.data);
    parts.push(Buffer.from("\r\n", "utf8"));
  }

  parts.push(Buffer.from(`--${boundary}--\r\n`, "utf8"));
  return {
    body: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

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
    albumTitles.length > 0
      ? ` (${albumTitles.slice(0, 2).join(", ")}${albumTitles.length > 2 ? ", dll." : ""})`
      : "";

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
    const sender = [
      order.paymentSenderName,
      order.paymentMethodNote ? `(${order.paymentMethodNote})` : "",
    ]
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

export function formatCashOrderMessage(params: {
  order: OrderRecord;
  brandName: string;
  adminOrderUrl?: string | null;
}): string {
  const { order, brandName, adminOrderUrl } = params;
  const albumTitles = Array.from(
    new Set(order.items.map((i) => i.albumTitle?.trim()).filter(Boolean) as string[])
  );
  const albumSummary =
    albumTitles.length > 0
      ? ` (${albumTitles.slice(0, 2).join(", ")}${albumTitles.length > 2 ? ", dll." : ""})`
      : "";

  const lines: string[] = [
    `💵 <b>Permintaan Pembayaran Cash / Tunai — ${escapeTelegramHtml(brandName)}</b>`,
    "",
    `• <b>Kode Pesanan:</b> <code>${escapeTelegramHtml(order.orderCode)}</code>`,
    `• <b>Pemesan:</b> ${escapeTelegramHtml(order.buyerName)}`,
    `• <b>WhatsApp:</b> +${escapeTelegramHtml(order.buyerWhatsapp)}`,
    `• <b>Pesanan:</b> ${order.items.length} foto${escapeTelegramHtml(albumSummary)}`,
    `• <b>Total Tunai:</b> <b>${escapeTelegramHtml(formatRupiah(order.totalAmount))}</b>`,
    "",
    "Segera terima pembayaran tunai secara langsung lalu klik validasi agar foto HD tanpa watermark terbuka untuk konsumen.",
  ];

  if (adminOrderUrl) {
    lines.push("");
    lines.push(`🔗 Panel Validasi: ${escapeTelegramHtml(adminOrderUrl)}`);
  }

  return lines.join("\n");
}

export async function notifyTelegramCashOrder(params: {
  order: OrderRecord;
  settings: Pick<
    AppSettings,
    "telegramEnabled" | "telegramBotToken" | "telegramChatId" | "brandName" | "publicBaseUrl"
  >;
  fetchImpl?: typeof fetch;
}): Promise<{ sent: number; failed: number }> {
  const { order, settings, fetchImpl } = params;
  if (!settings.telegramEnabled) return { sent: 0, failed: 0 };

  const token = settings.telegramBotToken?.trim();
  const chatIds = parseTelegramChatIds(settings.telegramChatId || "");
  if (!token || chatIds.length === 0) return { sent: 0, failed: 0 };

  const baseUrl = settings.publicBaseUrl?.trim().replace(/\/+$/, "") || "";
  const adminOrderUrl = baseUrl
    ? `${baseUrl}/admin/orders?focus=${encodeURIComponent(order.orderCode)}`
    : null;

  const text = formatCashOrderMessage({
    order,
    brandName: settings.brandName || "Kejepret",
    adminOrderUrl,
  });

  const replyMarkup =
    adminOrderUrl && isTelegramInlineUrlAllowed(adminOrderUrl)
      ? {
          inline_keyboard: [[{ text: "💵 Validasi Pembayaran Tunai", url: adminOrderUrl }]],
        }
      : undefined;

  let sent = 0;
  let failed = 0;

  await Promise.all(
    chatIds.map(async (chatId) => {
      try {
        const msgBody: Record<string, unknown> = {
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        };
        if (replyMarkup) msgBody.reply_markup = replyMarkup;

        const res = await callTelegramJson(token, "sendMessage", msgBody, fetchImpl);
        if (res.ok) {
          sent += 1;
        } else {
          const errText = await res.text().catch(() => "");
          console.error("[telegram:cashOrder]", chatId, res.status, errText);
          failed += 1;
        }
      } catch (err) {
        console.error("[telegram:cashOrder]", chatId, err);
        failed += 1;
      }
    })
  );

  return { sent, failed };
}

async function callTelegramJson(
  token: string,
  methodName: string,
  payload?: Record<string, unknown>,
  fetchImpl?: typeof fetch
): Promise<SimpleHttpResponse> {
  const path = `/bot${token}/${methodName}`;
  const bodyStr = payload ? JSON.stringify(payload) : undefined;
  if (fetchImpl) {
    return fetchImpl(`${TELEGRAM_API_BASE}${path}`, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: bodyStr,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  }
  return telegramRequestWithRetry({
    path,
    method: payload ? "POST" : "GET",
    headers: payload ? { "Content-Type": "application/json" } : undefined,
    body: bodyStr ? Buffer.from(bodyStr, "utf8") : undefined,
  });
}

async function callTelegramPhoto(
  token: string,
  fields: Record<string, string>,
  photoBuffer: Buffer,
  filename: string,
  fetchImpl?: typeof fetch
): Promise<SimpleHttpResponse> {
  const path = `/bot${token}/sendPhoto`;
  if (fetchImpl) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      fd.append(k, v);
    }
    fd.append("photo", new Blob([new Uint8Array(photoBuffer)], { type: "image/jpeg" }), filename);
    return fetchImpl(`${TELEGRAM_API_BASE}${path}`, {
      method: "POST",
      body: fd,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  }

  const mp = buildMultipartFormData(fields, {
    fieldName: "photo",
    filename,
    contentType: "image/jpeg",
    data: photoBuffer,
  });
  return telegramRequestWithRetry({
    path,
    method: "POST",
    headers: { "Content-Type": mp.contentType },
    body: mp.body,
  });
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
  const { order, proofBuffer, settings, fetchImpl } = params;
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
          const fields: Record<string, string> = {
            chat_id: chatId,
            caption,
            parse_mode: "HTML",
          };
          if (replyMarkup) fields.reply_markup = replyMarkup;

          const photoRes = await callTelegramPhoto(
            token,
            fields,
            proofBuffer,
            `bukti_${order.orderCode}.jpg`,
            fetchImpl
          );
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
          const msgRes = await callTelegramJson(token, "sendMessage", msgBody, fetchImpl);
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
  const { fetchImpl } = params;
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
    const meRes = await callTelegramJson(token, "getMe", undefined, fetchImpl);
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
      const sendRes = await callTelegramJson(
        token,
        "sendMessage",
        {
          chat_id: cid,
          text,
          parse_mode: "HTML",
        },
        fetchImpl
      );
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
