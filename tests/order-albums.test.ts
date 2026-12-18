import test from "node:test";
import assert from "node:assert/strict";
import { groupOrderItemsByAlbum } from "../src/lib/order-albums";
import type { OrderItemRecord } from "../src/lib/types";

function makeItem(partial: Partial<OrderItemRecord> & { id: string }): OrderItemRecord {
  return {
    orderId: "ord-1",
    albumId: "alb-1",
    albumTitle: "Tari ClassMeet – Kamera Syifa",
    albumSlug: "tari-classmeet",
    immichAssetId: `asset-${partial.id}`,
    photoNumber: 1,
    unitPrice: 1500,
    ...partial,
  };
}

test("groupOrderItemsByAlbum groups single-album order items cleanly", () => {
  const groups = groupOrderItemsByAlbum([
    makeItem({ id: "1", photoNumber: 1 }),
    makeItem({ id: "2", photoNumber: 2 }),
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].albumId, "alb-1");
  assert.equal(groups[0].albumTitle, "Tari ClassMeet – Kamera Syifa");
  assert.equal(groups[0].items.length, 2);
});

test("groupOrderItemsByAlbum separates multi-album orders and preserves fallback title", () => {
  const groups = groupOrderItemsByAlbum([
    makeItem({ id: "1", albumId: "alb-1", albumTitle: "Class Meeting 2627", photoNumber: 5 }),
    makeItem({ id: "2", albumId: "alb-2", albumTitle: "Tari ClassMeet – Kamera Syifa", photoNumber: 1 }),
    makeItem({ id: "3", albumId: "alb-1", albumTitle: "Class Meeting 2627", photoNumber: 9 }),
    makeItem({ id: "4", albumId: "alb-3", albumTitle: "   ", photoNumber: 2 }),
  ]);

  assert.equal(groups.length, 3);
  assert.equal(groups[0].albumTitle, "Class Meeting 2627");
  assert.deepEqual(
    groups[0].items.map((i) => i.photoNumber),
    [5, 9]
  );
  assert.equal(groups[1].albumTitle, "Tari ClassMeet – Kamera Syifa");
  assert.equal(groups[1].items.length, 1);
  assert.equal(groups[2].albumTitle, "Album");
});
