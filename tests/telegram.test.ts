import assert from "node:assert/strict";
import test from "node:test";
import {
  escapeTelegramHtml,
  formatCashOrderMessage,
  formatPaymentProofCaption,
  isTelegramInlineUrlAllowed,
  notifyTelegramCashOrder,
  notifyTelegramPaymentProof,
  parseTelegramChatIds,
} from "../src/lib/telegram";
import type { OrderRecord } from "../src/lib/types";

function makeSampleOrder(overrides?: Partial<OrderRecord>): OrderRecord {
  return {
    id: "ord-1",
    orderCode: "KJP-261217-H8WV",
    accessToken: "secret-token",
    buyerName: "Ahmad <N> & Team",
    buyerWhatsapp: "6281234567890",
    buyerNote: "Kelas 11 IPA 2",
    subtotal: 25000,
    discountAmount: 5000,
    uniqueCode: 143,
    totalAmount: 20143,
    paymentMethod: "qris",
    status: "WAITING_VERIFICATION",
    paymentProofPath: "proof.jpg",
    paymentSenderName: "Ahmad N",
    paymentMethodNote: "GoPay",
    paymentUploadedAt: "2026-12-17T05:00:00.000Z",
    verifiedAt: null,
    rejectedReason: null,
    downloadCount: 0,
    createdAt: "2026-12-17T04:55:00.000Z",
    updatedAt: "2026-12-17T05:00:00.000Z",
    items: [
      {
        id: "item-1",
        orderId: "ord-1",
        albumId: "alb-1",
        albumTitle: "Class Meeting 2627",
        albumSlug: "class-meeting-2627",
        immichAssetId: "asset-1",
        photoNumber: 1,
        unitPrice: 5000,
      },
    ],
    ...overrides,
  };
}

test("escapeTelegramHtml escapes HTML special characters", () => {
  assert.equal(escapeTelegramHtml("A & B <test>"), "A &amp; B &lt;test&gt;");
});

test("parseTelegramChatIds splits and deduplicates numeric and group chat IDs", () => {
  assert.deepEqual(
    parseTelegramChatIds("123456789, -1009876543210; 123456789 invalid! @mychannel"),
    ["123456789", "-1009876543210", "@mychannel"]
  );
});

test("isTelegramInlineUrlAllowed allows public IP/domain and rejects localhost", () => {
  assert.equal(isTelegramInlineUrlAllowed("http://103.150.10.20:4040/admin/orders"), true);
  assert.equal(isTelegramInlineUrlAllowed("https://kejepret.ahmadnursyifa.my.id/admin/orders"), true);
  assert.equal(isTelegramInlineUrlAllowed("http://localhost:3000/admin/orders"), false);
  assert.equal(isTelegramInlineUrlAllowed("http://127.0.0.1:4040/admin/orders"), false);
});

test("formatPaymentProofCaption escapes buyer fields and respects 1024-char limit", () => {
  const order = makeSampleOrder({ buyerNote: "Catatan panjang ".repeat(100) });
  const caption = formatPaymentProofCaption({
    order,
    brandName: "Kejepret",
    adminOrderUrl: "http://103.10.10.10:4040/admin/orders?focus=KJP-261217-H8WV",
  });
  assert.ok(caption.includes("Ahmad &lt;N&gt; &amp; Team"));
  assert.ok(caption.includes("Rp 20.143"));
  assert.ok(caption.includes("kode unik +143"));
  assert.ok(caption.length <= 1024);
});

test("notifyTelegramPaymentProof sends photo and falls back to sendMessage when sendPhoto fails", async () => {
  const calls: Array<{ url: string; method?: string }> = [];
  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, method: init?.method });
    if (url.endsWith("/sendPhoto")) {
      return new Response(JSON.stringify({ ok: false, description: "Bad Request" }), {
        status: 400,
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const res = await notifyTelegramPaymentProof({
    order: makeSampleOrder(),
    proofBuffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    settings: {
      telegramEnabled: true,
      telegramBotToken: "123:ABC",
      telegramChatId: "111111, -100222222",
      brandName: "Kejepret",
      publicBaseUrl: "http://103.10.10.10:4040",
    },
    fetchImpl: mockFetch,
  });

  assert.equal(res.sent, 2);
  assert.equal(res.failed, 0);
  // 2 chat IDs x (1 sendPhoto attempt + 1 fallback sendMessage) = 4 calls
  assert.equal(calls.length, 4);
  assert.ok(calls.some((c) => c.url.includes("/bot123:ABC/sendPhoto")));
  assert.ok(calls.some((c) => c.url.includes("/bot123:ABC/sendMessage")));
});

test("formatCashOrderMessage and notifyTelegramCashOrder send Cash validation alerts", async () => {
  const cashOrder = makeSampleOrder({
    paymentMethod: "cash",
    uniqueCode: 0,
    totalAmount: 20000,
    paymentProofPath: null,
  });

  const msg = formatCashOrderMessage({
    order: cashOrder,
    brandName: "Kejepret",
    adminOrderUrl: "http://103.10.10.10:4040/admin/orders?focus=KJP-261217-H8WV",
  });
  assert.ok(msg.includes("Cash / Tunai"));
  assert.ok(msg.includes("Rp 20.000"));
  assert.ok(msg.includes("KJP-261217-H8WV"));

  const sentPayloads: string[] = [];
  const mockFetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    sentPayloads.push(String(init?.body || ""));
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const res = await notifyTelegramCashOrder({
    order: cashOrder,
    settings: {
      telegramEnabled: true,
      telegramBotToken: "123:ABC",
      telegramChatId: "5929546790",
      brandName: "Kejepret",
      publicBaseUrl: "http://103.10.10.10:4040",
    },
    fetchImpl: mockFetch,
  });

  assert.equal(res.sent, 1);
  assert.equal(res.failed, 0);
  assert.equal(sentPayloads.length, 1);
  assert.ok(sentPayloads[0].includes("Validasi Pembayaran Tunai"));
});
