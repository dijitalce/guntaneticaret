import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  alternativesByProductIds,
  featuredProducts,
  getBrandBySlug,
  getCategoryById,
  getCategoryBySlug,
  getManufacturerBySlug,
  getModelBySlug,
  getProductBySlug,
  listModelsForBrand,
  listPopularCategories,
  listProducts,
  listVisibleBrands,
  listVisibleGenerations,
  listVisibleModels,
  mostViewedProducts,
  listingFacets,
  listingFacetsForCategory,
  relatedProducts,
  type ListingQuery,
} from "@guntan/catalog";
import { NAV_CACHE_TTL_SECONDS } from "@guntan/config";
import { banners, db } from "@guntan/db";
import { and, asc, eq } from "drizzle-orm";

const LISTING_CACHE_TTL_SECONDS = 600;
const PRODUCT_CACHE_TTL_SECONDS = 300;

export const cachedVisibleBrands = cache(async (tenantId: string) => {
  const rows = await unstable_cache(
    () => listVisibleBrands(tenantId),
    ["nav-brands", tenantId, "v2"],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
  // Tenant sync sırasında boş sonuç gelirse cache’i zehirleme.
  if (rows.length === 0) return listVisibleBrands(tenantId);
  return rows;
});

export const cachedBanners = cache((tenantId: string) =>
  unstable_cache(
    async () => {
      try {
        return await db
          .select({ id: banners.id, title: banners.title, imageUrl: banners.imageUrl, href: banners.href, placement: banners.placement })
          .from(banners)
          .where(and(eq(banners.tenantId, tenantId), eq(banners.isActive, 1)))
          .orderBy(asc(banners.sortOrder), asc(banners.createdAt))
          .limit(24);
      } catch {
        return [];
      }
    },
    ["banners", tenantId],
    { revalidate: 60 },
  )(),
);

/**
 * Başbuğ liste grupları (araç markası/menşei) kategori olarak gelir; "Parça kategorileri"nde
 * fren, motor gibi parça gruplarının arasında görünmemeleri için ayıklanır.
 */
const VEHICLE_GROUP_CATEGORY_SLUGS = new Set([
  "agir-vasita",
  "bmw",
  "cin",
  "elektri-kli-araclar",
  "elektrikli-araclar",
  "fiat",
  "ford",
  "japon",
  "kore",
  "mercedes",
  "opel",
  "peugeot-citroen",
  "renault",
  "universal",
  "volkswagen",
  "volvo",
]);

export const cachedPopularCategories = cache((limit = 8) => {
  return unstable_cache(
    async () =>
      (await listPopularCategories(limit + VEHICLE_GROUP_CATEGORY_SLUGS.size))
        .filter((c) => !VEHICLE_GROUP_CATEGORY_SLUGS.has(c.slug))
        .slice(0, limit),
    ["nav-categories", String(limit), "v2"],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
});

export const cachedVisibleModels = cache((tenantId: string) =>
  unstable_cache(
    () => listVisibleModels(tenantId),
    ["nav-all-models", tenantId, "v2"],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )(),
);

export const cachedVisibleGenerations = cache((tenantId: string) =>
  unstable_cache(
    () => listVisibleGenerations(tenantId),
    ["nav-all-generations", tenantId, "v1"],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )(),
);

export function cachedModelsForBrand(tenantId: string, brandId: string) {
  return unstable_cache(
    () => listModelsForBrand(tenantId, brandId),
    ["nav-models", tenantId, brandId],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedBrandBySlug(tenantId: string, slug: string) {
  return unstable_cache(
    () => getBrandBySlug(tenantId, slug),
    ["brand-slug", tenantId, slug],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedModelBySlug(brandId: string, slug: string) {
  return unstable_cache(
    () => getModelBySlug(brandId, slug),
    ["model-slug", brandId, slug],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedCategoryBySlug(slug: string) {
  return unstable_cache(
    () => getCategoryBySlug(slug),
    ["category-slug", slug],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedCategoryById(id: string) {
  return unstable_cache(
    () => getCategoryById(id),
    ["category-id", id],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedManufacturerBySlug(slug: string) {
  return unstable_cache(
    () => getManufacturerBySlug(slug),
    ["manufacturer-slug", slug],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedListProducts(query: ListingQuery) {
  return unstable_cache(
    () => listProducts(query),
    [
      "listing-fitv6-cat-tree",
      query.tenantId,
      query.brandId ?? "",
      query.modelId ?? "",
      query.categoryId ?? "",
      query.manufacturerId ?? "",
      query.engineId ?? "",
      query.inStock ? "1" : "0",
      String(query.minPrice ?? ""),
      String(query.maxPrice ?? ""),
      query.sort ?? "",
      String(query.page ?? 1),
    ],
    { revalidate: LISTING_CACHE_TTL_SECONDS },
  )();
}

export function cachedListingFacets(tenantId: string, brandId: string, modelId?: string) {
  return unstable_cache(
    () => listingFacets(tenantId, brandId, modelId),
    ["listing-facets-v3-snap", tenantId, brandId, modelId ?? "all"],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export function cachedListingFacetsForCategory(tenantId: string, categoryId: string) {
  return unstable_cache(
    () => listingFacetsForCategory(tenantId, categoryId),
    ["listing-facets-cat-v3-snap", tenantId, categoryId],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
}

export const cachedFeaturedProducts = cache((tenantId: string, limit = 8) => {
  return unstable_cache(
    () => featuredProducts(tenantId, limit),
    ["featured-img-v1", tenantId, String(limit)],
    { revalidate: NAV_CACHE_TTL_SECONDS },
  )();
});

export function cachedProductBySlug(tenantId: string, slug: string) {
  return unstable_cache(
    () => getProductBySlug(tenantId, slug),
    ["product-slug", tenantId, slug],
    { revalidate: PRODUCT_CACHE_TTL_SECONDS },
  )();
}

export function cachedRelatedProducts(tenantId: string, productId: string, modelId: string | undefined, limit = 8) {
  return unstable_cache(
    () => relatedProducts(tenantId, productId, modelId, limit),
    ["related-products-fitv3", tenantId, productId, modelId ?? "", String(limit)],
    { revalidate: PRODUCT_CACHE_TTL_SECONDS },
  )();
}

export function cachedAlternatives(tenantId: string, productId: string, limit = 12) {
  return unstable_cache(
    async () => (await alternativesByProductIds(tenantId, [productId], limit)).get(productId) ?? [],
    ["product-alternatives-v1", tenantId, productId, String(limit)],
    { revalidate: PRODUCT_CACHE_TTL_SECONDS },
  )();
}

export const cachedMostViewedProducts = cache((tenantId: string) => {
  return unstable_cache(
    () => mostViewedProducts(tenantId, 32),
    ["most-viewed-v1", tenantId],
    { revalidate: 3600 },
  )();
});

/** Listeden her gün (Türkiye saatiyle) farklı bir dilim; liste bitince başa döner. */
export function dailySlice<T>(items: T[], size: number, now = Date.now()): T[] {
  if (items.length <= size) return items;
  const day = Math.floor((now + 3 * 3600_000) / 86_400_000);
  const start = (day * size) % items.length;
  return Array.from({ length: size }, (_, i) => items[(start + i) % items.length]!);
}
