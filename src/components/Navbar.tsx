"use client";

import Link from "next/link";
import { Aperture, ReceiptText, ShoppingBag } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { CartDrawer } from "./CartDrawer";

export function Navbar({ brandName = "Kejepret" }: { brandName?: string }) {
  const { totalCount, setDrawerOpen, hydrated, recentOrders } = useCart();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-[#FAF9F6]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-amber-400 shadow-sm transition-transform duration-200 group-hover:scale-105">
              <Aperture className="h-5 w-5" />
            </span>
            <span className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-zinc-950">
              {brandName}
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/cek-pesanan"
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950"
            >
              <ReceiptText className="h-4 w-4 text-zinc-500" />
              <span>Cek Pesanan</span>
              {hydrated && recentOrders.length > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                  {recentOrders.length}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative inline-flex items-center gap-2 rounded-full bg-zinc-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-zinc-800 active:scale-[0.98]"
            >
              <ShoppingBag className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline">Keranjang</span>
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-xs font-bold text-zinc-950">
                {totalCount}
              </span>
            </button>
          </nav>
        </div>
      </header>
      <CartDrawer />
    </>
  );
}
