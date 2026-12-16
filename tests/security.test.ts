import assert from "node:assert/strict";
import test from "node:test";
import {
  createAdminSessionToken,
  generateOrderCode,
  hashPassword,
  normalizeWhatsApp,
  verifyAdminSessionToken,
  verifyPassword,
} from "../src/lib/auth";
import { parseImmichShareUrl } from "../src/lib/immich";

test("password hashing and verification work with scrypt", () => {
  const hash = hashPassword("SuperSecret123!");
  assert.equal(verifyPassword("SuperSecret123!", hash), true);
  assert.equal(verifyPassword("wrong-pass", hash), false);
});

test("admin HMAC session token validates authentic tokens and rejects tampered tokens", () => {
  const token = createAdminSessionToken();
  assert.equal(verifyAdminSessionToken(token), true);
  assert.equal(verifyAdminSessionToken(token + "x"), false);
  assert.equal(verifyAdminSessionToken("invalid.token"), false);
});

test("normalizeWhatsApp converts Indonesian local numbers to 62 format", () => {
  assert.equal(normalizeWhatsApp("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsApp("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizeWhatsApp("81234567890"), "6281234567890");
});

test("generateOrderCode produces readable KJP-YYMMDD-XXXX format", () => {
  const code = generateOrderCode(new Date("2026-12-16T00:00:00Z"));
  assert.match(code, /^KJP-261216-[A-Z2-9]{4}$/);
});

test("parseImmichShareUrl extracts base URL and share key cleanly", () => {
  const parsed = parseImmichShareUrl(
    "https://foto.ahmadnursyifa.my.id/share/E_y-EksoQRAMN6Qm1NMOKsUHLZEip1a6q9iWWDd_HjCfpAAepyODJqRsTf9tbxMOaTI",
    "https://foto.ahmadnursyifa.my.id"
  );
  assert.equal(parsed.baseUrl, "https://foto.ahmadnursyifa.my.id");
  assert.equal(
    parsed.shareKey,
    "E_y-EksoQRAMN6Qm1NMOKsUHLZEip1a6q9iWWDd_HjCfpAAepyODJqRsTf9tbxMOaTI"
  );
});
