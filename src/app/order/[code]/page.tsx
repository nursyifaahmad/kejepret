import { Navbar } from "@/components/Navbar";
import { OrderDetailClient } from "@/components/OrderDetailClient";
import { getPublicBrandSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { code } = await params;
  const { token = "" } = await searchParams;
  const brand = getPublicBrandSettings();

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar brandName={brand.brandName} />
      <OrderDetailClient orderCode={code} token={token} />
    </div>
  );
}
