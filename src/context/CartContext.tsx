"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { calculateAlbumPricing } from "@/lib/pricing";
import type { AlbumPricingResult, CartItem, SavedOrderRef } from "@/lib/types";

const CART_STORAGE_KEY = "kejepret_cart_v1";
const ORDERS_STORAGE_KEY = "kejepret_recent_orders_v1";

export interface CartAlbumGroup {
  albumId: string;
  albumSlug: string;
  albumTitle: string;
  items: CartItem[];
  pricing: AlbumPricingResult;
}

interface CartContextValue {
  items: CartItem[];
  hydrated: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  toggleItem: (item: CartItem) => void;
  addItems: (items: CartItem[]) => void;
  removeItem: (albumId: string, immichAssetId: string) => void;
  clearCart: () => void;
  isInCart: (albumId: string, immichAssetId: string) => boolean;
  groups: CartAlbumGroup[];
  totalCount: number;
  regularSubtotal: number;
  totalDiscount: number;
  grandTotal: number;
  recentOrders: SavedOrderRef[];
  saveRecentOrder: (ref: SavedOrderRef) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [recentOrders, setRecentOrders] = useState<SavedOrderRef[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const rawCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (rawCart) {
        const parsed = JSON.parse(rawCart);
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const rawOrders = window.localStorage.getItem(ORDERS_STORAGE_KEY);
      if (rawOrders) {
        const parsedOrders = JSON.parse(rawOrders);
        if (Array.isArray(parsedOrders)) setRecentOrders(parsedOrders);
      }
    } catch {
      // ignore corrupted storage
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore quota errors
    }
  }, [items, hydrated]);

  const itemKeySet = useMemo(
    () => new Set(items.map((i) => `${i.albumId}:${i.immichAssetId}`)),
    [items]
  );

  const isInCart = useCallback(
    (albumId: string, immichAssetId: string) =>
      itemKeySet.has(`${albumId}:${immichAssetId}`),
    [itemKeySet]
  );

  const toggleItem = useCallback((item: CartItem) => {
    setItems((prev) => {
      const exists = prev.some(
        (x) => x.albumId === item.albumId && x.immichAssetId === item.immichAssetId
      );
      if (exists) {
        return prev.filter(
          (x) => !(x.albumId === item.albumId && x.immichAssetId === item.immichAssetId)
        );
      }
      return [...prev, item];
    });
  }, []);

  const addItems = useCallback((incoming: CartItem[]) => {
    setItems((prev) => {
      const existingKeys = new Set(prev.map((x) => `${x.albumId}:${x.immichAssetId}`));
      const toAdd = incoming.filter(
        (x) => !existingKeys.has(`${x.albumId}:${x.immichAssetId}`)
      );
      return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
    });
  }, []);

  const removeItem = useCallback((albumId: string, immichAssetId: string) => {
    setItems((prev) =>
      prev.filter((x) => !(x.albumId === albumId && x.immichAssetId === immichAssetId))
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const saveRecentOrder = useCallback((ref: SavedOrderRef) => {
    setRecentOrders((prev) => {
      const filtered = prev.filter((o) => o.orderCode !== ref.orderCode);
      const next = [ref, ...filtered].slice(0, 10);
      try {
        window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const { groups, totalCount, regularSubtotal, totalDiscount, grandTotal } = useMemo(() => {
    const map = new Map<string, CartItem[]>();
    for (const item of items) {
      const list = map.get(item.albumId) ?? [];
      list.push(item);
      map.set(item.albumId, list);
    }

    const computedGroups: CartAlbumGroup[] = [];
    let regSub = 0;
    let disc = 0;
    let grand = 0;

    for (const [albumId, albumItems] of map.entries()) {
      const sample = albumItems[0];
      const sortedItems = [...albumItems].sort((a, b) => a.photoNumber - b.photoNumber);
      const pricing = calculateAlbumPricing(
        sortedItems.length,
        sample.pricePerPhoto,
        sample.bundles,
        sample.totalAlbumAssets,
        sample.allAlbumPrice
      );
      regSub += pricing.regularSubtotal;
      disc += pricing.discountAmount;
      grand += pricing.finalTotal;
      computedGroups.push({
        albumId,
        albumSlug: sample.albumSlug,
        albumTitle: sample.albumTitle,
        items: sortedItems,
        pricing,
      });
    }

    return {
      groups: computedGroups,
      totalCount: items.length,
      regularSubtotal: regSub,
      totalDiscount: disc,
      grandTotal: grand,
    };
  }, [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      drawerOpen,
      setDrawerOpen,
      toggleItem,
      addItems,
      removeItem,
      clearCart,
      isInCart,
      groups,
      totalCount,
      regularSubtotal,
      totalDiscount,
      grandTotal,
      recentOrders,
      saveRecentOrder,
    }),
    [
      items,
      hydrated,
      drawerOpen,
      toggleItem,
      addItems,
      removeItem,
      clearCart,
      isInCart,
      groups,
      totalCount,
      regularSubtotal,
      totalDiscount,
      grandTotal,
      recentOrders,
      saveRecentOrder,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
