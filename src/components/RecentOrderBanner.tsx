"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ReceiptText, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/pricing";

export function RecentOrderBanner() {
  const { hydrated, recentOrders } = useCart();
  const [dismissed, setDismissed] = useState(false);

  if (!hydrated || dismissed || recentOrders.length === 0) {
    return null;
  }

  const latest = recentOrders[0];

  return (
    <div className="border-b border-amber-200/90 bg-amber-50/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 text-xs sm:text-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 shadow-xs">
            <ReceiptText className="h-4 w-4" />
          </span>
          <p className="truncate text-zinc-800">
            <span className="font-semibold text-zinc-950">Pesanan terakhir Anda tersimpan:</span>{" "}
            <span className="rounded bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-400">
              {latest.orderCode}
            </span>{" "}
            <span className="hidden text-zinc-600 md:inline">
              • {latest.buyerName} ({formatRupiah(latest.totalAmount)})
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/order/${latest.orderCode}?token=${latest.accessToken}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-zinc-800"
          >
            <span>Buka Status / Download Foto</span>
            <ArrowRight className="h-3.5 w-3.5 text-amber-400" />
          </Link>
          {recentOrders.length > 1 && (
            <Link
              href="/cek-pesanan"
              className="hidden rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 sm:inline-flex"
            >
              Semua ({recentOrders.length})
            </Link>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Tutup banner pesanan terakhir"
            className="rounded-full p-1 text-zinc-500 hover:bg-amber-200/70 hover:text-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
