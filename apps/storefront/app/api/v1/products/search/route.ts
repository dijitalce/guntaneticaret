import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { searchCatalog } from "@guntan/catalog";
import { resolveTenantByHost } from "@guntan/tenant";
import { guardProductApi } from "../../../../../src/product-api-guard";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/products/search?q=...&limit=10
 * Salt okunur: yalnızca ürün arama. Sipariş/müşteri verisine erişimi yoktur.
 * Kimlik: Authorization: Bearer <anahtar> (veya X-Api-Key). Ayrıntı: product-api-guard.ts
 */
export async function GET(request: Request) {
  const h = await headers();
  const guard = guardProductApi(h);
  if (!guard.ok) {
    return NextResponse.json(
      { error: guard.error },
      { status: guard.status, headers: { "cache-control": "no-store", ...(guard.retryAfter ? { "retry-after": String(guard.retryAfter) } : {}) } },
    );
  }
  const host = h.get("x-request-host") ?? h.get("host") ?? "";
  const tenant = await resolveTenantByHost(host);
  if (!tenant) return NextResponse.json({ hits: [] }, { headers: { "cache-control": "no-store" } });

  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").slice(0, 120);
  const limit = Math.min(20, Math.max(1, Number(params.get("limit")) || 10));
  if (q.trim().length < 2) return NextResponse.json({ hits: [] }, { headers: { "cache-control": "no-store" } });

  const found = await searchCatalog(tenant.tenant.id, q, limit);
  const base = `https://${host}`;
  const hits = found.map((p) => ({
    id: p.id,
    sku: p.sku,
    title: p.title,
    price: p.price,
    manufacturer: p.manufacturer,
    inStock: p.stockStatus === "in_stock",
    url: `${base}/urun/${p.slug}`,
    image: p.thumbnail,
  }));
  return NextResponse.json({ hits }, { headers: { "cache-control": "no-store" } });
}
