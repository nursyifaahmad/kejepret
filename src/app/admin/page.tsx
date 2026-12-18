"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Images,
  Loader2,
  QrCode,
  TrendingUp,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { groupOrderItemsByAlbum } from "@/lib/order-albums";
import { formatRupiah } from "@/lib/pricing";
import type { OrderRecord } from "@/lib/types";

interface StatsResponse {
  stats: {
    waitingVerification: number;
    pendingPayment: number;
    verifiedOrders: number;
    totalOrders: number;
    verifiedRevenue: number;
    totalPhotosSold: number;
    publishedAlbums: number;
    totalAlbums: number;
  };
  waitingOrders: OrderRecord[];
  setupChecklist: {
    hasQris: boolean;
    hasImmichApiKey: boolean;
    hasAdminWhatsapp: boolean;
    hasAlbums: boolean;
  };
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/stats", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell waitingCount={data?.stats.waitingVerification}>
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-zinc-950">
            Dashboard Studio
          </h1>
          <p className="text-sm text-zinc-500">
            Ringkasan penjualan foto dan antrean verifikasi pembayaran.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/albums"
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-zinc-800"
          >
            <Images className="h-4 w-4 text-amber-400" />
            <span>Tambah Album Immich</span>
          </Link>
        </div>
      </div>

      {loading || !data ? (
        <div className="flex items-center justify-center py-20 text-zinc-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
          <span>Memuat data...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Setup Alerts if QRIS or Albums missing */}
          {(!data.setupChecklist.hasQris || !data.setupChecklist.hasAlbums) && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-amber-950">
                    Lengkapi Konfigurasi Awal Website
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {!data.setupChecklist.hasQris && (
                      <Link
                        href="/admin/settings"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        <span>Upload Gambar QRIS</span>
                      </Link>
                    )}
                    {!data.setupChecklist.hasAlbums && (
                      <Link
                        href="/admin/albums"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800"
                      >
                        <Images className="h-3.5 w-3.5 text-amber-400" />
                        <span>Import Album Immich Pertama</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/admin/orders"
              className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">Menunggu Verifikasi</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-zinc-950">
                {data.stats.waitingVerification}
              </p>
              <p className="mt-1 text-xs text-amber-700">
                {data.stats.waitingVerification > 0
                  ? "Segera cek bukti bayar →"
                  : "Semua bukti sudah diperiksa"}
              </p>
            </Link>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">Pendapatan Terverifikasi</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <TrendingUp className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-2xl font-extrabold text-zinc-950">
                {formatRupiah(data.stats.verifiedRevenue)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Dari {data.stats.verifiedOrders} pesanan lunas
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">Foto Terjual</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-zinc-950">
                {data.stats.totalPhotosSold}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Total {data.stats.totalOrders} pesanan masuk
              </p>
            </div>

            <Link
              href="/admin/albums"
              className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500">Album Aktif</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
                  <Images className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-3xl font-extrabold text-zinc-950">
                {data.stats.publishedAlbums}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Dari {data.stats.totalAlbums} total album terimpor
              </p>
            </Link>
          </div>

          {/* Antrean Verifikasi Cepat */}
          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                  Antrean Verifikasi Pembayaran
                </h2>
                <p className="text-xs text-zinc-500">
                  Pesanan QRIS yang sudah unggah bukti &amp; permintaan pembayaran Cash / Tunai.
                </p>
              </div>
              <Link
                href="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:underline"
              >
                <span>Semua Pesanan</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {data.waitingOrders.length === 0 ? (
              <div className="rounded-2xl bg-zinc-50 py-10 text-center text-sm text-zinc-500">
                Tidak ada pesanan yang menunggu verifikasi saat ini.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {data.waitingOrders.map((order) => {
                  const albumGroups = groupOrderItemsByAlbum(order.items);
                  return (
                    <div
                      key={order.id}
                      className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-zinc-950 px-2 py-0.5 font-mono text-xs font-bold text-amber-400">
                            {order.orderCode}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              order.paymentMethod === "cash"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-zinc-100 text-zinc-700"
                            }`}
                          >
                            {order.paymentMethod === "cash" ? "Tunai" : "QRIS"}
                          </span>
                          <span className="text-sm font-bold text-zinc-900">
                            {order.buyerName}
                          </span>
                          <span className="text-xs text-zinc-500">({order.items.length} foto)</span>
                        </div>
                        {albumGroups.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {albumGroups.map((ag) => (
                              <span
                                key={ag.albumId}
                                className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200/70"
                              >
                                <Images className="h-3 w-3 shrink-0 text-amber-700" />
                                <span>{ag.albumTitle}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="mt-1 text-xs text-zinc-500">
                          Total:{" "}
                          <strong className="font-mono text-zinc-900">
                            {formatRupiah(order.totalAmount)}
                          </strong>
                          {order.paymentMethod === "cash" && " • Bayar Tunai Langsung"}
                          {order.paymentSenderName && ` • Pengirim: ${order.paymentSenderName}`}
                          {order.paymentMethodNote && ` (${order.paymentMethodNote})`}
                        </p>
                      </div>
                      <Link
                        href={`/admin/orders?focus=${order.orderCode}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300"
                      >
                        <span>
                          {order.paymentMethod === "cash"
                            ? "Validasi Pembayaran Tunai"
                            : "Periksa Bukti & Verifikasi"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
