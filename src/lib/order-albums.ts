import type { OrderItemRecord } from "./types";

export interface OrderAlbumGroup {
  albumId: string;
  albumTitle: string;
  albumSlug: string;
  items: OrderItemRecord[];
}

/**
 * Group an order's photo items by their source album while preserving order.
 * Handles single-album, multi-album, and deleted/missing album title fallbacks.
 */
export function groupOrderItemsByAlbum(items: OrderItemRecord[]): OrderAlbumGroup[] {
  const map = new Map<string, OrderAlbumGroup>();
  for (const item of items) {
    const key = item.albumId || "__unknown__";
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(key, {
        albumId: item.albumId,
        albumTitle: item.albumTitle?.trim() || "Album",
        albumSlug: item.albumSlug || "",
        items: [item],
      });
    }
  }
  return Array.from(map.values());
}
