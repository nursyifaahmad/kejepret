"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CloudDownload,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Images,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { formatRupiah } from "@/lib/pricing";
import type { AlbumRecord, BundleRule } from "@/lib/types";

interface AdminAlbum extends Omit<AlbumRecord, "immichShareKey"> {
  hasShareKey?: boolean;
  watermarkVersion?: number;
}

interface RemoteImmichAlbum {
  id: string;
  albumName: string;
  description: string;
  assetCount: number;
  startDate: string | null;
  alreadyImported: boolean;
}

export default function AdminAlbumsPage() {
  const [albums, setAlbums] = useState<AdminAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Import Modal State
  const [importOpen, setImportOpen] = useState(false);
  const [importTab, setImportTab] = useState<"share_link" | "api_key">("share_link");
  const [shareUrl, setShareUrl] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [pricePerPhoto, setPricePerPhoto] = useState("5000");
  const [allAlbumPrice, setAllAlbumPrice] = useState("");
  const [bundles, setBundles] = useState<BundleRule[]>([
    { qty: 5, totalPrice: 20000, label: "Paket 5 Foto" },
  ]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Remote Immich Albums (API Key mode)
  const [remoteAlbums, setRemoteAlbums] = useState<RemoteImmichAlbum[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [selectedRemoteId, setSelectedRemoteId] = useState("");

  // Edit Modal State
  const [editingAlbum, setEditingAlbum] = useState<AdminAlbum | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editPrice, setEditPrice] = useState("5000");
  const [editAllPrice, setEditAllPrice] = useState("");
  const [editBundles, setEditBundles] = useState<BundleRule[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAlbums = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/albums", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { albums: AdminAlbum[] };
      setAlbums(json.albums);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlbums();
  }, [loadAlbums]);

  async function loadRemoteImmichAlbums() {
    setLoadingRemote(true);
    setRemoteError(null);
    try {
      const res = await fetch("/api/admin/immich/albums", { cache: "no-store" });
      const json = (await res.json()) as { albums?: RemoteImmichAlbum[]; error?: string };
      if (!res.ok) {
        setRemoteError(json.error || "Gagal memuat album dari Immich.");
        setRemoteAlbums([]);
      } else {
        setRemoteAlbums(json.albums || []);
      }
    } catch {
      setRemoteError("Gagal menghubungi server.");
    } finally {
      setLoadingRemote(false);
    }
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImportError(null);
    setImporting(true);
    try {
      const res = await fetch("/api/admin/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: importTab,
          shareUrl: importTab === "share_link" ? shareUrl : undefined,
          immichAlbumId: importTab === "api_key" ? selectedRemoteId : undefined,
          title: customTitle.trim() || undefined,
          pricePerPhoto: Number(pricePerPhoto) || 0,
          allAlbumPrice: allAlbumPrice.trim() ? Number(allAlbumPrice) : null,
          bundles: bundles.filter((b) => b.qty >= 2 && b.totalPrice >= 0),
          isPublished: true,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setImportError(json.error || "Gagal mengimpor album.");
        setImporting(false);
        return;
      }
      setImportOpen(false);
      setShareUrl("");
      setCustomTitle("");
      setSelectedRemoteId("");
      await loadAlbums();
    } catch {
      setImportError("Koneksi gagal saat sinkronisasi album.");
    } finally {
      setImporting(false);
    }
  }

  async function handleSync(albumId: string) {
    setSyncingId(albumId);
    try {
      await fetch(`/api/admin/albums/${albumId}/sync`, { method: "POST" });
      await loadAlbums();
    } finally {
      setSyncingId(null);
    }
  }

  async function handleTogglePublish(album: AdminAlbum) {
    await fetch(`/api/admin/albums/${album.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !album.isPublished }),
    });
    await loadAlbums();
  }

  async function handleDelete(album: AdminAlbum) {
    if (!window.confirm(`Hapus album "${album.title}" dari website? (Foto di Immich tetap aman)`)) {
      return;
    }
    await fetch(`/api/admin/albums/${album.id}`, { method: "DELETE" });
    await loadAlbums();
  }

  function openEditModal(album: AdminAlbum) {
    setEditingAlbum(album);
    setEditTitle(album.title);
    setEditSlug(album.slug);
    setEditDesc(album.description);
    setEditDate(album.eventDate || "");
    setEditPrice(String(album.pricePerPhoto));
    setEditAllPrice(album.allAlbumPrice !== null ? String(album.allAlbumPrice) : "");
    setEditBundles(album.bundles.map((b) => ({ ...b })));
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAlbum) return;
    setSavingEdit(true);
    try {
      await fetch(`/api/admin/albums/${editingAlbum.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          slug: editSlug,
          description: editDesc,
          eventDate: editDate.trim() || null,
          pricePerPhoto: Number(editPrice) || 0,
          allAlbumPrice: editAllPrice.trim() ? Number(editAllPrice) : null,
          bundles: editBundles.filter((b) => b.qty >= 2 && b.totalPrice >= 0),
        }),
      });
      setEditingAlbum(null);
      await loadAlbums();
    } finally {
      setSavingEdit(false);
    }
  }

  async function copyAlbumLink(album: AdminAlbum) {
    const url = `${window.location.origin}/album/${album.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(album.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <AdminShell>
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-zinc-950">
            Manajemen Album Immich
          </h1>
          <p className="text-sm text-zinc-500">
            Import album dari Immich (API Key atau Share Link), atur harga satuan & paket bundle.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setImportOpen(true);
            setImportError(null);
          }}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4 text-amber-400" />
          <span>Import Album dari Immich</span>
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
          <span>Memuat daftar album...</span>
        </div>
      ) : albums.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
            <Images className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-zinc-900">
            Belum Ada Album Terimpor
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">
            Klik tombol di bawah untuk mengimpor album dari server Immich Anda menggunakan Share
            Link atau API Key.
          </p>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4 text-amber-400" />
            <span>Import Album Pertama</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {albums.map((album) => (
            <div
              key={album.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm"
            >
              <div className="flex gap-4 p-5">
                <div className="h-24 w-28 shrink-0 overflow-hidden rounded-2xl bg-zinc-900">
                  {album.coverAssetId ? (
                    <img
                      src={`/api/media/watermarked/${album.id}/${album.coverAssetId}?v=grid&wv=${album.watermarkVersion || 1}`}
                      alt={album.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-zinc-600">
                      <Images className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        album.isPublished
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-zinc-200 text-zinc-600"
                      }`}
                    >
                      {album.isPublished ? "Publik" : "Draft"}
                    </span>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-600">
                      {album.sourceType === "api_key" ? "API Key" : "Share Link"}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                      {album.assetCount} foto
                    </span>
                  </div>

                  <h3 className="mt-1.5 truncate font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                    {album.title}
                  </h3>
                  <p className="font-mono text-xs text-zinc-500">/album/{album.slug}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-zinc-900">
                      {formatRupiah(album.pricePerPhoto)}/foto
                    </span>
                    {album.bundles.map((b, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800"
                      >
                        <Sparkles className="h-3 w-3" />
                        {b.qty} foto = {formatRupiah(b.totalPrice)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-zinc-100 bg-zinc-50/80 px-4 py-3">
                <button
                  type="button"
                  onClick={() => copyAlbumLink(album)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  {copiedId === album.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === album.id ? "Disalin!" : "Salin Link"}</span>
                </button>

                <a
                  href={`/album/${album.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Lihat</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleSync(album.id)}
                  disabled={syncingId === album.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingId === album.id ? "animate-spin" : ""}`} />
                  <span>Sync Foto</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(album)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Harga & Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePublish(album)}
                  title={album.isPublished ? "Sembunyikan (Draft)" : "Publikasikan"}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
                >
                  {album.isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(album)}
                  title="Hapus album dari web"
                  className="ml-auto rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* IMPORT MODAL */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                Import Album dari Immich
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Source Mode Tabs */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setImportTab("share_link")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                  importTab === "share_link"
                    ? "bg-white text-zinc-950 shadow-sm"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Tempel Share Link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportTab("api_key");
                  loadRemoteImmichAlbums();
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                  importTab === "api_key"
                    ? "bg-white text-zinc-950 shadow-sm"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <CloudDownload className="h-3.5 w-3.5" />
                <span>Dari Akun Immich (API Key)</span>
              </button>
            </div>

            {importError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                {importError}
              </div>
            )}

            <form onSubmit={handleImportSubmit} className="mt-5 space-y-4">
              {importTab === "share_link" ? (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-zinc-700">
                    Immich Share Link Album <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shareUrl}
                    onChange={(e) => setShareUrl(e.target.value)}
                    placeholder="https://foto.ahmadnursyifa.my.id/share/..."
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Share key hanya disimpan di server — tidak pernah dibocorkan ke pembeli.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-700">
                      Pilih Album di Server Immich
                    </label>
                    <button
                      type="button"
                      onClick={loadRemoteImmichAlbums}
                      className="text-[11px] font-semibold text-amber-700 hover:underline"
                    >
                      Muat Ulang
                    </button>
                  </div>
                  {loadingRemote ? (
                    <div className="flex items-center justify-center rounded-xl border border-zinc-200 py-8 text-xs text-zinc-500">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Mengambil album dari Immich...
                    </div>
                  ) : remoteError ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                      {remoteError}
                    </div>
                  ) : (
                    <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-200 p-2">
                      {remoteAlbums.map((ra) => (
                        <label
                          key={ra.id}
                          className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-xs ${
                            selectedRemoteId === ra.id
                              ? "bg-amber-100 font-bold text-zinc-950"
                              : "hover:bg-zinc-50"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="remoteAlbum"
                              value={ra.id}
                              checked={selectedRemoteId === ra.id}
                              onChange={() => setSelectedRemoteId(ra.id)}
                            />
                            <span>{ra.albumName}</span>
                            {ra.alreadyImported && (
                              <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px]">
                                Sudah ada
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-zinc-500">{ra.assetCount} foto</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Judul Tampilan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Kosongkan = nama asli album"
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Harga per Foto (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={pricePerPhoto}
                    onChange={(e) => setPricePerPhoto(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                  />
                </div>
              </div>

              <BundleEditor bundles={bundles} onChange={setBundles} />

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Harga Paket Borong Semua Foto 1 Album (Opsional, Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={allAlbumPrice}
                  onChange={(e) => setAllAlbumPrice(e.target.value)}
                  placeholder="Kosongkan jika tidak ada paket borong"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={importing || (importTab === "api_key" && !selectedRemoteId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {importing && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{importing ? "Menyinkronkan Foto..." : "Import & Publikasikan"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingAlbum && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                Edit Album & Harga
              </h2>
              <button
                type="button"
                onClick={() => setEditingAlbum(null)}
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">Judul Album</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">URL Slug</label>
                  <input
                    type="text"
                    required
                    value={editSlug}
                    onChange={(e) => setEditSlug(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">Deskripsi</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-xs focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">Tanggal Acara</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Harga per Foto (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                  />
                </div>
              </div>

              <BundleEditor bundles={editBundles} onChange={setEditBundles} />

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Harga Borong Semua Foto (Opsional, Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={editAllPrice}
                  onChange={(e) => setEditAllPrice(e.target.value)}
                  placeholder="Kosongkan jika tidak dipakai"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingAlbum(null)}
                  className="rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-800"
                >
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

function BundleEditor({
  bundles,
  onChange,
}: {
  bundles: BundleRule[];
  onChange: (next: BundleRule[]) => void;
}) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-zinc-800">Paket Bundle Diskon</span>
        <button
          type="button"
          onClick={() => onChange([...bundles, { qty: 10, totalPrice: 35000, label: "" }])}
          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-amber-700 shadow-sm hover:bg-amber-50"
        >
          <Plus className="h-3 w-3" />
          <span>Tambah Paket</span>
        </button>
      </div>

      {bundles.length === 0 ? (
        <p className="text-[11px] text-zinc-500">Belum ada paket bundle (hanya harga satuan).</p>
      ) : (
        <div className="space-y-2">
          {bundles.map((b, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <div className="col-span-3">
                <input
                  type="number"
                  min={2}
                  value={b.qty}
                  onChange={(e) => {
                    const next = [...bundles];
                    next[idx] = { ...b, qty: Number(e.target.value) || 2 };
                    onChange(next);
                  }}
                  placeholder="Jml"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="col-span-4">
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={b.totalPrice}
                  onChange={(e) => {
                    const next = [...bundles];
                    next[idx] = { ...b, totalPrice: Number(e.target.value) || 0 };
                    onChange(next);
                  }}
                  placeholder="Harga Rp"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="col-span-4">
                <input
                  type="text"
                  value={b.label || ""}
                  onChange={(e) => {
                    const next = [...bundles];
                    next[idx] = { ...b, label: e.target.value };
                    onChange(next);
                  }}
                  placeholder={`Paket ${b.qty} Foto`}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => onChange(bundles.filter((_, i) => i !== idx))}
                  className="rounded p-1 text-zinc-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
