import assert from "node:assert/strict";
import test from "node:test";
import { calculateAlbumPricing, formatRupiah, slugify } from "../src/lib/pricing";

test("calculateAlbumPricing computes single unit prices accurately", () => {
  const res = calculateAlbumPricing(3, 5000, []);
  assert.equal(res.regularSubtotal, 15000);
  assert.equal(res.finalTotal, 15000);
  assert.equal(res.discountAmount, 0);
  assert.equal(res.nudge, null);
});

test("calculateAlbumPricing applies optimal bundle combination with DP", () => {
  const bundles = [
    { qty: 5, totalPrice: 20000, label: "Paket 5 Foto" },
    { qty: 10, totalPrice: 35000, label: "Paket 10 Foto" },
  ];

  // Exact 5 photos -> 20.000 (save 5.000)
  const res5 = calculateAlbumPricing(5, 5000, bundles);
  assert.equal(res5.finalTotal, 20000);
  assert.equal(res5.discountAmount, 5000);

  // 6 photos -> 1x Paket 5 (20.000) + 1x Satuan (5.000) = 25.000
  const res6 = calculateAlbumPricing(6, 5000, bundles);
  assert.equal(res6.finalTotal, 25000);
  assert.equal(res6.discountAmount, 5000);

  // 15 photos -> 1x Paket 10 (35.000) + 1x Paket 5 (20.000) = 55.000
  const res15 = calculateAlbumPricing(15, 5000, bundles);
  assert.equal(res15.finalTotal, 55000);
  assert.equal(res15.discountAmount, 20000);
});

test("calculateAlbumPricing generates smart upsell nudge when close to bundle", () => {
  const bundles = [{ qty: 5, totalPrice: 20000 }];
  const res4 = calculateAlbumPricing(4, 5000, bundles);
  assert.equal(res4.finalTotal, 20000);
  assert.ok(res4.nudge);
  assert.equal(res4.nudge.needMore, 1);
  assert.equal(res4.nudge.targetQty, 5);
  assert.equal(res4.nudge.potentialSavings, 5000);
});

test("calculateAlbumPricing applies all-album borong price when buying entire album", () => {
  const bundles = [{ qty: 5, totalPrice: 20000 }];
  const resAll = calculateAlbumPricing(30, 5000, bundles, 30, 90000);
  assert.equal(resAll.finalTotal, 90000);
  assert.equal(resAll.discountAmount, 60000);
  assert.match(resAll.appliedSummary, /Borong/);
});

test("formatRupiah and slugify format Indonesian values properly", () => {
  assert.equal(formatRupiah(0), "Rp 0");
  assert.equal(formatRupiah(25000), "Rp 25.000");
  assert.equal(formatRupiah(1250500), "Rp 1.250.500");
  assert.equal(slugify("Class Meeting 2627!"), "class-meeting-2627");
});
