"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  ExternalLink,
  Images,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { groupOrderItemsByAlbum } from "@/lib/order-albums";
import { formatRupiah } from "@/lib/pricing";
import type { OrderRecord, OrderStatus } from "@/lib/types";

const STATUS_TABS: Array<{ key: OrderStatus | "ALL"; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "WAITING_VERIFICATION", label: "Menunggu Verifikasi" },
  { key: "PENDING_PAYMENT", label: "Belum Bayar" },
  { key: "VERIFIED", label: "Terverifikasi" },
  { key: "REJECTED", label: "Ditolak" },
];

const REJECT_PRESETS_QRIS = [
  "Nominal transfer tidak sesuai total tagihan.",
  "Screenshot bukti transfer buram / terpotong, mohon upload ulang.",
  "Dana belum masuk ke mutasi QRIS kami.",
];

const REJECT_PRESETS_CASH = [
  "Pembayaran tunai belum diterima oleh admin/fotografer.",
  "Nominal uang tunai belum sesuai total tagihan.",
  "Pesanan dibatalkan atas permintaan pembeli.",
];

interface AlbumFilterOption {
  id: string;
  title: string;
  slug: string;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [albums, setAlbums] = useState<AlbumFilterOption[]>([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState("");
  const [brandName, setBrandName] = useState("Kejepret");
  const [watermarkVersion, setWatermarkVersion] = useState(1);

  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [albumFilter, setAlbumFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState(REJECT_PRESETS_QRIS[0]);
  const [acting, setActing] = useState(false);
  const [zoomProof, setZoomProof] = useState(false);
  const focusCodeRef = useRef<string | null>(null);

  useEffect(() => {
    const focusParam = new URLSearchParams(window.location.search).get("focus")?.trim();
    if (focusParam) {
      focusCodeRef.current = focusParam.toUpperCase();
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (statusFilter !== "ALL") sp.set("status", statusFilter);
      if (albumFilter) sp.set("albumId", albumFilter);
      if (search.trim()) sp.set("search", search.trim());
      const res = await fetch(`/api/admin/orders?${sp.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        orders: OrderRecord[];
        albums?: AlbumFilterOption[];
        publicBaseUrl: string;
        brandName: string;
        watermarkVersion: number;
      };
      setOrders(json.orders);
      if (json.albums) {
        setAlbums(json.albums);
      }
      setPublicBaseUrl(json.publicBaseUrl);
      setBrandName(json.brandName);
      setWatermarkVersion(json.watermarkVersion);
      setSelectedOrder((prev) => {
        if (focusCodeRef.current) {
          const target = json.orders.find(
            (o) => o.orderCode.toUpperCase() === focusCodeRef.current
          );
          if (target) {
            focusCodeRef.current = null;
            return target;
          }
        }
        if (!prev) return json.orders[0] ?? null;
        return json.orders.find((o) => o.id === prev.id) ?? json.orders[0] ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, [albumFilter, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 180);
    return () => clearTimeout(t);
  }, [loadOrders]);

  async function handleAction(orderId: string, action: "verify" | "reject", reason?: string) {
    setActing(true);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      if (res.ok) {
        setRejectOpen(false);
        await loadOrders();
      }
    } finally {
      setActing(false);
    }
  }

  async function handleDelete(orderId: string) {
    if (!window.confirm("Hapus pesanan ini secara permanen?")) return;
    setActing(true);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, { method: "DELETE" });
      if (res.ok) {
        setSelectedOrder(null);
        await loadOrders();
      }
    } finally {
      setActing(false);
    }
  }

  function buildWhatsAppUnlockLink(order: OrderRecord): string {
    const base =
      publicBaseUrl || (typeof window !== "undefined" ? window.location.origin : "");
    const orderUrl = `${base.replace(/\/+$/, "")}/order/${order.orderCode}?token=${order.accessToken}`;
    const msg =
      order.status === "VERIFIED"
        ? `Halo ${order.buyerName}! Pembayaran untuk pesanan *${order.orderCode}* (${order.items.length} foto) di *${brandName}* sudah kami verifikasi.\n\nSilakan download foto asli resolusi penuh tanpa watermark di link berikut:\n${orderUrl}\n\nTerima kasih!`
        : `Halo ${order.buyerName}, berikut link status pesanan *${order.orderCode}* di *${brandName}*:\n${orderUrl}`;
    return `https://wa.me/${order.buyerWhatsapp}?text=${encodeURIComponent(msg)}`;
  }

  const waitingCount = orders.filter((o) => o.status === "WAITING_VERIFICATION").length;
  const selectedAlbumOption = albums.find((a) => a.id === albumFilter) ?? null;
  const selectedAlbumGroups = selectedOrder ? groupOrderItemsByAlbum(selectedOrder.items) : [];
  const filteredVerifiedTotal = orders
    .filter((o) => o.status === "VERIFIED")
    .reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <AdminShell waitingCount={waitingCount}>
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-zinc-950">
            Pesanan & Verifikasi Pembayaran
          </h1>
          <p className="text-sm text-zinc-500">
            Periksa bukti transfer QRIS atau pembayaran Cash / Tunai lalu klik Verifikasi untuk membuka foto asli tanpa watermark.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-bold text-zinc-800 hover:bg-zinc-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.key
                  ? "bg-zinc-950 text-white"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {albums.length > 0 && (
            <div className="relative sm:w-56">
              <Images className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-600" />
              <select
                aria-label="Filter berdasarkan album"
                value={albumFilter}
                onChange={(e) => setAlbumFilter(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs font-semibold text-zinc-800 focus:border-zinc-950 focus:outline-none"
              >
                <option value="">Semua Album</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode / nama / WA / album..."
              className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-zinc-950 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Active Album Filter Recap Strip */}
      {selectedAlbumOption && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950">
          <div className="flex flex-wrap items-center gap-2">
            <Images className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Album: <strong>{selectedAlbumOption.title}</strong>
            </span>
            <span className="text-amber-700/60">•</span>
            <span>
              <strong>{orders.length}</strong> transaksi
            </span>
            <span className="text-amber-700/60">•</span>
            <span>
              Terverifikasi:{" "}
              <strong className="font-mono">{formatRupiah(filteredVerifiedTotal)}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAlbumFilter("")}
            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
          >
            Tampilkan Semua Album
          </button>
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
          <span>Memuat pesanan...</span>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 bg-white py-16 text-center text-sm text-zinc-500">
          Belum ada pesanan untuk filter ini.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Orders List */}
          <div className="space-y-2.5 lg:col-span-5">
            {orders.map((order) => {
              const active = selectedOrder?.id === order.id;
              const albumGroups = groupOrderItemsByAlbum(order.items);
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrder(order);
                    setRejectOpen(false);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    active
                      ? "border-zinc-950 bg-white shadow-md ring-1 ring-zinc-950"
                      : "border-zinc-200 bg-white hover:border-zinc-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-zinc-950">
                        {order.orderCode}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          order.paymentMethod === "cash"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {order.paymentMethod === "cash" ? "Tunai" : "QRIS"}
                      </span>
                    </div>
                    <StatusPill status={order.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-zinc-900">{order.buyerName}</p>
                  {albumGroups.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {albumGroups.slice(0, 2).map((ag) => (
                        <span
                          key={ag.albumId}
                          className="inline-flex max-w-full items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200/70"
                        >
                          <Images className="h-3 w-3 shrink-0 text-amber-700" />
                          <span className="truncate">{ag.albumTitle}</span>
                        </span>
                      ))}
                      {albumGroups.length > 2 && (
                        <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                          +{albumGroups.length - 2} album
                        </span>
                      )}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500">
                    <span>
                      {order.items.length} foto • +{order.buyerWhatsapp}
                    </span>
                    <span className="font-mono font-bold text-zinc-900">
                      {formatRupiah(order.totalAmount)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Inspection & Verification Panel */}
          <div className="lg:col-span-7">
            {selectedOrder ? (
              <div className="sticky top-6 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-zinc-950 px-2.5 py-1 font-mono text-sm font-bold text-amber-400">
                        {selectedOrder.orderCode}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          selectedOrder.paymentMethod === "cash"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {selectedOrder.paymentMethod === "cash" ? (
                          <>
                            <Banknote className="h-3 w-3" />
                            Cash / Tunai
                          </>
                        ) : (
                          <>
                            <QrCode className="h-3 w-3" />
                            QRIS
                          </>
                        )}
                      </span>
                      <StatusPill status={selectedOrder.status} />
                    </div>
                    <h2 className="mt-2 font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
                      {selectedOrder.buyerName}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      WA: <span className="font-mono">+{selectedOrder.buyerWhatsapp}</span>
                      {selectedOrder.buyerNote && ` • Catatan: ${selectedOrder.buyerNote}`}
                    </p>
                    {selectedAlbumGroups.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-zinc-400">Album:</span>
                        {selectedAlbumGroups.map((ag) => (
                          <span
                            key={ag.albumId}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-950 ring-1 ring-amber-200"
                          >
                            <Images className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                            <span>{ag.albumTitle}</span>
                            <span className="font-mono text-[11px] text-amber-700">
                              ({ag.items.length} foto)
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Total Tagihan
                    </p>
                    <p className="font-mono text-2xl font-extrabold text-zinc-950">
                      {formatRupiah(selectedOrder.totalAmount)}
                    </p>
                    {selectedOrder.uniqueCode > 0 && (
                      <p className="font-mono text-[11px] text-amber-700">
                        Termasuk kode unik +{selectedOrder.uniqueCode}
                      </p>
                    )}
                  </div>
                </div>

                {/* Payment Proof / Cash Validation Inspection */}
                <div className="mt-5">
                  {selectedOrder.paymentMethod === "cash" ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                          <Banknote className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-emerald-950">
                            Pembayaran Cash / Tunai Langsung
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                            Konsumen memilih bayar tunai langsung tanpa upload bukti transfer.
                            Pastikan Anda telah menerima uang tunai sebesar{" "}
                            <strong className="font-mono">
                              {formatRupiah(selectedOrder.totalAmount)}
                            </strong>{" "}
                            dari <strong>{selectedOrder.buyerName}</strong> sebelum menekan tombol
                            validasi di bawah.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Bukti Pembayaran QRIS
                      </p>
                      {selectedOrder.paymentProofPath ? (
                        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
                          <img
                            src={`/api/orders/${encodeURIComponent(selectedOrder.orderCode)}/proof?t=${encodeURIComponent(selectedOrder.paymentUploadedAt || "1")}`}
                            alt="Bukti bayar"
                            onClick={() => setZoomProof(true)}
                            className="mx-auto max-h-80 cursor-zoom-in rounded-xl border border-zinc-200 object-contain"
                          />
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                            <span>
                              {selectedOrder.paymentSenderName && (
                                <>
                                  Pengirim: <strong>{selectedOrder.paymentSenderName}</strong> •{" "}
                                </>
                              )}
                              {selectedOrder.paymentMethodNote && (
                                <>
                                  Via: <strong>{selectedOrder.paymentMethodNote}</strong>
                                </>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => setZoomProof(true)}
                              className="font-semibold text-amber-700 hover:underline"
                            >
                              Perbesar Bukti
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
                          Pembeli belum mengunggah bukti pembayaran.
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Verification Actions */}
                <div className="mt-5 space-y-3">
                  {selectedOrder.status !== "VERIFIED" && (
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleAction(selectedOrder.id, "verify")}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {acting ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        <span>
                          {selectedOrder.paymentMethod === "cash"
                            ? "Validasi Pembayaran Tunai & Buka Foto Asli"
                            : "Verifikasi & Buka Foto Asli"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => {
                          const presets =
                            selectedOrder.paymentMethod === "cash"
                              ? REJECT_PRESETS_CASH
                              : REJECT_PRESETS_QRIS;
                          setRejectReason(presets[0]);
                          setRejectOpen((v) => !v);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-bold text-red-700 hover:bg-red-100"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  )}

                  {rejectOpen && (
                    <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
                      <p className="text-xs font-bold text-red-900">Pilih / Tulis Alasan Penolakan:</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(selectedOrder.paymentMethod === "cash"
                          ? REJECT_PRESETS_CASH
                          : REJECT_PRESETS_QRIS
                        ).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRejectReason(preset)}
                            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] text-red-800 hover:bg-red-100"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        className="mt-2.5 w-full rounded-xl border border-red-200 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      />
                      <div className="mt-2.5 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectOpen(false)}
                          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-zinc-600"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleAction(selectedOrder.id, "reject", rejectReason)}
                          className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                        >
                          Konfirmasi Tolak
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quick WhatsApp & Order Link buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={buildWhatsAppUnlockLink(selectedOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>
                        {selectedOrder.status === "VERIFIED"
                          ? "Kirim Link Download via WhatsApp"
                          : "Hubungi Pembeli via WhatsApp"}
                      </span>
                    </a>

                    <a
                      href={`/order/${selectedOrder.orderCode}?token=${selectedOrder.accessToken}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Buka Halaman Pembeli</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDelete(selectedOrder.id)}
                      className="ml-auto inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>

                {/* Purchased Photos List grouped by Album */}
                <div className="mt-6 border-t border-zinc-100 pt-5">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Daftar Foto ({selectedOrder.items.length})
                  </p>
                  <div className="space-y-4">
                    {selectedAlbumGroups.map((ag) => (
                      <div key={ag.albumId}>
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                          <Images className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                          <span>{ag.albumTitle}</span>
                          <span className="font-mono text-[11px] font-normal text-zinc-400">
                            ({ag.items.length} foto)
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                          {ag.items.map((item) => (
                            <div
                              key={item.id}
                              className="relative aspect-square overflow-hidden rounded-lg bg-zinc-200"
                            >
                              <img
                                src={`/api/media/watermarked/${item.albumId}/${item.immichAssetId}?v=grid&wv=${watermarkVersion}`}
                                alt={`#${item.photoNumber}`}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute bottom-0.5 left-0.5 rounded bg-zinc-950/75 px-1 font-mono text-[9px] text-white">
                                #{String(item.photoNumber).padStart(3, "0")}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Zoom Proof Modal */}
      {zoomProof && selectedOrder?.paymentProofPath && (
        <div
          onClick={() => setZoomProof(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 p-4 backdrop-blur"
        >
          <img
            src={`/api/orders/${encodeURIComponent(selectedOrder.orderCode)}/proof?t=${encodeURIComponent(selectedOrder.paymentUploadedAt || "1")}`}
            alt="Bukti bayar zoom"
            className="max-h-[90vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </AdminShell>
  );
}

function StatusPill({ status }: { status: OrderStatus }) {
  switch (status) {
    case "VERIFIED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
          <CheckCircle2 className="h-3 w-3" />
          Terverifikasi
        </span>
      );
    case "WAITING_VERIFICATION":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
          <Clock className="h-3 w-3" />
          Perlu Cek
        </span>
      );
    case "REJECTED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
          <AlertTriangle className="h-3 w-3" />
          Ditolak
        </span>
      );
    default:
      return (
        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-600">
          Belum Bayar
        </span>
      );
  }
}
