import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Images,
  QrCode,
  Search,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { RecentOrderBanner } from "@/components/RecentOrderBanner";
import { getPublicBrandSettings, listAlbums } from "@/lib/db";
import { formatRupiah } from "@/lib/pricing";

export const dynamic = "force-dynamic";

function formatEventDate(dateStr: string | null): string | null {
  if (!dateStr) return null;
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(d);
  } catch {
    return dateStr;
  }
}

export default function HomePage() {
  const brand = getPublicBrandSettings();
  const albums = listAlbums(true);

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar brandName={brand.brandName} />
      <RecentOrderBanner />

      {/* Editorial Dark Hero */}
      <section className="relative overflow-hidden bg-zinc-950 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, rgba(245, 158, 11, 0.28), transparent 45%), radial-gradient(circle at 85% 75%, rgba(255, 255, 255, 0.12), transparent 40%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-amber-300 backdrop-blur">
              <Camera className="h-3.5 w-3.5" />
              <span>Galeri Penebusan Foto Resmi • Resolusi Penuh</span>
            </div>

            <h1 className="mt-5 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              {brand.brandTagline}
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
              Cari foto Anda di album acara, masukkan pilihan ke keranjang, bayar lewat QRIS atau
              Cash / Tunai, dan unduh file asli beresolusi penuh tanpa watermark setelah
              diverifikasi.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#daftar-album"
                className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-3 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all hover:bg-amber-300 active:scale-[0.98]"
              >
                <span>Jelajahi Album</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/cek-pesanan"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Search className="h-4 w-4 text-amber-300" />
                <span>Cek Status Pesanan</span>
              </Link>
            </div>
          </div>

          {/* 3-Step Visual Flow Strip */}
          <div className="mt-12 grid gap-3 border-t border-white/10 pt-8 sm:grid-cols-3">
            <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 font-mono text-sm font-bold text-amber-300">
                01
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Cari & Pilih Foto</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                  Gunakan filter jam pemotretan untuk menemukan momen Anda di ratusan foto acara.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                <QrCode className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Bayar QRIS atau Cash / Tunai</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                  Tanpa perlu daftar akun. Bisa scan QRIS atau pilih bayar tunai langsung ke admin.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Download Foto Asli HD</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                  Setelah diverifikasi admin, watermark otomatis hilang & siap unduh satuan/ZIP.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Album Showcase Grid */}
      <main id="daftar-album" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
              Koleksi Acara
            </p>
            <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
              Album Foto Tersedia
            </h2>
          </div>
          <p className="text-sm text-zinc-500">
            Menampilkan <strong className="text-zinc-900">{albums.length}</strong> album aktif
          </p>
        </div>

        {albums.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-300 bg-white p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
              <Images className="h-7 w-7" />
            </div>
            <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-zinc-900">
              Belum ada album yang dipublikasikan
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-500">
              Admin dapat mengimpor album langsung dari Immich (API Key atau Share Link) melalui
              dashboard admin.
            </p>
            <Link
              href="/admin"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              <span>Buka Admin Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {albums.map((album) => {
              const formattedDate = formatEventDate(album.eventDate);
              const bestBundle = album.bundles.length > 0 ? album.bundles[0] : null;

              return (
                <Link
                  key={album.id}
                  href={`/album/${album.slug}`}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-zinc-300 hover:shadow-xl hover:shadow-zinc-900/5"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
                    {album.coverAssetId ? (
                      <img
                        src={`/api/media/watermarked/${album.id}/${album.coverAssetId}?v=card&wv=${brand.watermarkVersion}`}
                        alt={album.title}
                        loading="lazy"
                        draggable={false}
                        className="no-select-media h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-600">
                        <Camera className="h-10 w-10" />
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-zinc-950/10 to-transparent" />

                    <div className="absolute left-3.5 top-3.5 flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-950/75 px-3 py-1 font-mono text-xs font-semibold text-white backdrop-blur-md">
                        <Images className="h-3 w-3 text-amber-400" />
                        {album.assetCount} foto
                      </span>
                      {bestBundle && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-zinc-950">
                          <Sparkles className="h-3 w-3" />
                          Paket {bestBundle.qty} Foto {formatRupiah(bestBundle.totalPrice)}
                        </span>
                      )}
                    </div>

                    <div className="absolute bottom-3.5 left-4 right-4 text-white">
                      {formattedDate && (
                        <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                          <Calendar className="h-3.5 w-3.5 text-amber-400" />
                          <span>{formattedDate}</span>
                        </p>
                      )}
                      <h3 className="font-[family-name:var(--font-display)] text-xl font-bold leading-snug tracking-tight">
                        {album.title}
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    {album.description ? (
                      <p className="line-clamp-2 text-sm text-zinc-600">{album.description}</p>
                    ) : (
                      <p className="text-sm text-zinc-500">
                        Preview ber-watermark tersedia. Pilih foto favorit Anda untuk tebus resolusi
                        asli.
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3.5">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Harga Satuan
                        </span>
                        <p className="font-mono text-base font-bold text-zinc-950">
                          {formatRupiah(album.pricePerPhoto)}
                          <span className="font-sans text-xs font-normal text-zinc-500">
                            {" "}
                            / foto
                          </span>
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3.5 py-2 text-xs font-bold text-zinc-900 transition-colors group-hover:bg-zinc-950 group-hover:text-white">
                        <span>Buka Album</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6 lg:px-8">
          <p>
            © {new Date().getFullYear()} <strong className="text-zinc-800">{brand.brandName}</strong>
            . Seluruh hak cipta foto dilindungi.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/cek-pesanan" className="hover:text-zinc-900">
              Cek Pesanan
            </Link>
            <Link href="/admin" className="hover:text-zinc-900">
              Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
