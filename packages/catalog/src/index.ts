import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import {
  categories,
  brandFacetKey,
  categoryFacetKey,
  compileVisibility,
  db,
  manufacturers,
  pool,
  productCategories,
  productFitments,
  productImages,
  productOems,
  products,
  readFacetSnapshot,
  tenantSeesAllCatalog,
  tenantVisibleBrands,
  vehicleBrands,
  vehicleEngines,
  vehicleGenerations,
  vehicleModels,
  writeFacetSnapshot,
  type BrandFacetSnapshot,
  type CategoryFacetSnapshot,
} from "@guntan/db";
import { runSearchAttempts, type SearchAttempt } from "./search-attempt";
import { LISTING_PAGE_SIZE, LISTING_SORT, type ListingSort } from "@guntan/types";

export { compileVisibility };

/** Satışta: aktif ve fiyatı girilmiş (0 TL ürün vitrine çıkmaz). */
function sellableSql() {
  return and(eq(products.status, "active"), gt(products.price, "0"))!;
}

function tenantVisibleSql(tenantId: string, seesAll: boolean) {
  if (seesAll) return sql`true`;
  return sql`exists (
    select 1 from tenant_catalog_index tci
    where tci.product_id = ${products.id}
      and tci.tenant_id = ${tenantId}
  )`;
}

function hasImageSql() {
  return sql`exists (
    select 1 from product_images pimg
    where pimg.product_id = ${products.id} and pimg.url <> ''
  )`;
}

/** Yüklenen (data URI) logolar sorguda taşınmaz; vitrin rotasının adresi döner. */
export const manufacturerLogoSql = sql<string | null>`case
  when ${manufacturers.logoUrl} like 'data:%' then concat('/uretici-logo/', ${manufacturers.slug}, '?v=', unix_timestamp(${manufacturers.updatedAt}))
  else nullif(${manufacturers.logoUrl}, '')
end`;

/** Arama dizininden gelen sonuçlar için üretici adı → panelde girilen logo. */
export async function manufacturerLogosByName(names: Array<string | null | undefined>) {
  const unique = [...new Set(names.filter((n): n is string => Boolean(n)))];
  if (!unique.length) return new Map<string, string>();
  const rows = await db
    .select({ name: manufacturers.name, logo: manufacturerLogoSql })
    .from(manufacturers)
    .where(and(inArray(manufacturers.name, unique), sql`${manufacturers.logoUrl} is not null and ${manufacturers.logoUrl} <> ''`));
  return new Map(rows.filter((r) => r.logo).map((r) => [r.name, r.logo!]));
}

const listingSelect = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  sku: products.sku,
  price: products.price,
  compareAtPrice: products.compareAtPrice,
  stockStatus: products.stockStatus,
  manufacturerName: manufacturers.name,
  manufacturerLogo: manufacturerLogoSql,
  createdAt: products.createdAt,
  stockQty: products.stockQty,
};

export function productImageUrl(
  productUrl: string | null | undefined,
  tenantPlaceholder: string | null | undefined,
  globalPlaceholder = "/placeholder-product.jpg",
): string {
  return productUrl || tenantPlaceholder || globalPlaceholder;
}

export type CardFitmentLink = { href: string; label: string };

/** Kartta görünen uyumlu marka/model özeti (aynı markada model adı tekrarlanmaz). */
export function formatCardFitments(
  rows: Array<{
    brandName: string;
    brandSlug: string;
    brandSort?: number | null;
    modelName: string;
    modelSlug: string;
    modelSort?: number | null;
  }>,
  maxItems = 3,
): { items: CardFitmentLink[]; extra: number } {
  const sorted = [...rows].sort(
    (a, b) =>
      (a.brandSort ?? 0) - (b.brandSort ?? 0) ||
      a.brandName.localeCompare(b.brandName, "tr") ||
      (a.modelSort ?? 0) - (b.modelSort ?? 0) ||
      a.modelName.localeCompare(b.modelName, "tr"),
  );
  const unique: typeof sorted = [];
  const seen = new Set<string>();
  for (const row of sorted) {
    const key = `${row.brandSlug}:${row.modelSlug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  const shown = unique.slice(0, maxItems);
  const items = shown.map((row, i) => {
    const prev = shown[i - 1];
    const sameBrand = prev?.brandSlug === row.brandSlug;
    return {
      href: `/${row.brandSlug}/${row.modelSlug}`,
      label: sameBrand ? row.modelName : `${row.brandName} ${row.modelName}`,
    };
  });
  return { items, extra: Math.max(0, unique.length - shown.length) };
}

export async function listVisibleBrands(tenantId: string) {
  return db
    .select({
      id: vehicleBrands.id,
      name: vehicleBrands.name,
      slug: vehicleBrands.slug,
      logoUrl: vehicleBrands.logoUrl,
    })
    .from(tenantVisibleBrands)
    .innerJoin(vehicleBrands, eq(tenantVisibleBrands.brandId, vehicleBrands.id))
    .where(and(eq(tenantVisibleBrands.tenantId, tenantId), eq(vehicleBrands.isActive, true)))
    .orderBy(asc(vehicleBrands.sortOrder), asc(vehicleBrands.name));
}

export async function getBrandBySlug(tenantId: string, slug: string) {
  const [row] = await db
    .select({
      id: vehicleBrands.id,
      name: vehicleBrands.name,
      slug: vehicleBrands.slug,
      logoUrl: vehicleBrands.logoUrl,
      seoContent: vehicleBrands.seoContent,
    })
    .from(tenantVisibleBrands)
    .innerJoin(vehicleBrands, eq(tenantVisibleBrands.brandId, vehicleBrands.id))
    .where(and(eq(tenantVisibleBrands.tenantId, tenantId), eq(vehicleBrands.slug, slug), eq(vehicleBrands.isActive, true)))
    .limit(1);
  return row ?? null;
}

export async function listModelsForBrand(tenantId: string, brandId: string) {
  return db
    .select({
      id: vehicleModels.id,
      name: vehicleModels.name,
      slug: vehicleModels.slug,
      imageUrl: vehicleModels.imageUrl,
    })
    .from(vehicleModels)
    .innerJoin(tenantVisibleBrands, and(
      eq(tenantVisibleBrands.brandId, vehicleModels.brandId),
      eq(tenantVisibleBrands.tenantId, tenantId),
    ))
    .where(and(eq(vehicleModels.brandId, brandId), eq(vehicleModels.isActive, true)))
    .orderBy(asc(vehicleModels.sortOrder), asc(vehicleModels.name));
}

export async function listVisibleGenerations(tenantId: string) {
  return db
    .select({
      modelId: vehicleGenerations.modelId,
      name: vehicleGenerations.name,
      yearFrom: vehicleGenerations.yearFrom,
      yearTo: vehicleGenerations.yearTo,
      imageUrl: vehicleGenerations.imageUrl,
    })
    .from(vehicleGenerations)
    .innerJoin(vehicleModels, eq(vehicleModels.id, vehicleGenerations.modelId))
    .innerJoin(tenantVisibleBrands, and(
      eq(tenantVisibleBrands.brandId, vehicleModels.brandId),
      eq(tenantVisibleBrands.tenantId, tenantId),
    ))
    .where(and(eq(vehicleGenerations.isActive, true), eq(vehicleModels.isActive, true)))
    .orderBy(asc(vehicleGenerations.yearFrom), asc(vehicleGenerations.name));
}

export async function listVisibleModels(tenantId: string) {
  return db
    .select({
      id: vehicleModels.id,
      brandId: vehicleModels.brandId,
      name: vehicleModels.name,
      slug: vehicleModels.slug,
      imageUrl: vehicleModels.imageUrl,
    })
    .from(vehicleModels)
    .innerJoin(tenantVisibleBrands, and(
      eq(tenantVisibleBrands.brandId, vehicleModels.brandId),
      eq(tenantVisibleBrands.tenantId, tenantId),
    ))
    .where(eq(vehicleModels.isActive, true))
    .orderBy(asc(vehicleModels.sortOrder), asc(vehicleModels.name));
}

export async function getModelBySlug(brandId: string, slug: string) {
  const [row] = await db
    .select()
    .from(vehicleModels)
    .where(and(eq(vehicleModels.brandId, brandId), eq(vehicleModels.slug, slug), eq(vehicleModels.isActive, true)))
    .limit(1);
  return row ?? null;
}

export async function getCategoryBySlug(slug: string) {
  const [row] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.slug, slug), eq(categories.isActive, true)))
    .orderBy(asc(categories.path))
    .limit(1);
  return row ?? null;
}

export async function getCategoryById(id: string) {
  const [row] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  return row ?? null;
}

export async function getManufacturerBySlug(slug: string) {
  const [row] = await db
    .select({
      id: manufacturers.id,
      name: manufacturers.name,
      slug: manufacturers.slug,
    })
    .from(manufacturers)
    .where(eq(manufacturers.slug, slug))
    .limit(1);
  return row ?? null;
}

const CAT_ID_TTL_MS = 10 * 60_000;
const catIdMem = new Map<string, { exp: number; value: string[] }>();

/** Category + all descendants via path prefix (supports nested trees). */
/**
 * Kategori + tüm altları. Path bozuk olsa bile parent_id ağacıyla toplar
 * (motor altında path'i kökte kalmış piston vb. ürünler kaybolmasın).
 */
async function categoryFilterIds(categoryId: string) {
  const hit = catIdMem.get(categoryId);
  if (hit && hit.exp > Date.now()) return hit.value;
  const [cat] = await db
    .select({ id: categories.id, path: categories.path })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!cat) {
    catIdMem.set(categoryId, { value: [categoryId], exp: Date.now() + CAT_ID_TTL_MS });
    return [categoryId];
  }

  const ids = new Set<string>([categoryId]);
  const byPath = await db
    .select({ id: categories.id })
    .from(categories)
    .where(sql`${categories.path} like ${`${cat.path}/%`}`);
  for (const r of byPath) ids.add(r.id);

  let frontier = [categoryId];
  while (frontier.length) {
    const children = await db
      .select({ id: categories.id })
      .from(categories)
      .where(inArray(categories.parentId, frontier));
    frontier = [];
    for (const child of children) {
      if (ids.has(child.id)) continue;
      ids.add(child.id);
      frontier.push(child.id);
    }
  }

  const value = [...ids];
  if (catIdMem.size > 400) catIdMem.clear();
  catIdMem.set(categoryId, { value, exp: Date.now() + CAT_ID_TTL_MS });
  return value;
}

async function primaryImagesByProductIds(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const images = await db
    .select({
      productId: productImages.productId,
      url: productImages.url,
      sortOrder: productImages.sortOrder,
    })
    .from(productImages)
    .where(inArray(productImages.productId, ids));
  const imageBy = new Map<string, string>();
  for (const img of images.sort((a, b) => a.sortOrder - b.sortOrder)) {
    if (!imageBy.has(img.productId)) imageBy.set(img.productId, img.url);
  }
  return imageBy;
}

export async function cardFitmentsByProductIds(ids: string[]) {
  const byProduct = new Map<string, { items: CardFitmentLink[]; extra: number }>();
  if (ids.length === 0) return byProduct;
  const rows = await db
    .select({
      productId: productFitments.productId,
      brandName: vehicleBrands.name,
      brandSlug: vehicleBrands.slug,
      brandSort: vehicleBrands.sortOrder,
      modelName: vehicleModels.name,
      modelSlug: vehicleModels.slug,
      modelSort: vehicleModels.sortOrder,
    })
    .from(productFitments)
    .innerJoin(vehicleBrands, eq(productFitments.vehicleBrandId, vehicleBrands.id))
    .innerJoin(vehicleModels, eq(productFitments.vehicleModelId, vehicleModels.id))
    .where(inArray(productFitments.productId, ids));
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = grouped.get(row.productId);
    if (list) list.push(row);
    else grouped.set(row.productId, [row]);
  }
  for (const id of ids) {
    byProduct.set(id, formatCardFitments(grouped.get(id) ?? [], 3));
  }
  return byProduct;
}

export type ListingQuery = {
  tenantId: string;
  brandId?: string;
  modelId?: string;
  categoryId?: string;
  manufacturerId?: string;
  engineId?: string;
  inStock?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: ListingSort;
  page?: number;
};

function listingOrder(sort: ListingSort) {
  if (sort === LISTING_SORT.PRICE_ASC) return asc(products.price);
  if (sort === LISTING_SORT.PRICE_DESC) return desc(products.price);
  if (sort === LISTING_SORT.NEW) return desc(products.createdAt);
  return desc(products.stockQty);
}

/**
 * Toplam sayı: snapshot varsa ve tutarlıysa kullan.
 * Tam sayfa gelmişse her zaman en az +1 sayfa aç (yanlış düşük snapshot / soft total
 * kategori sayfalarını 1–2 sayfaya kilitlemesin).
 */
function resolveListingTotal(snap: number | undefined, offset: number, rowCount: number, pageSize: number) {
  if (rowCount === 0) return typeof snap === "number" && snap >= 0 && offset === 0 ? snap : offset;
  if (rowCount < pageSize) {
    const exact = offset + rowCount;
    return typeof snap === "number" && snap >= exact ? snap : exact;
  }
  const atLeastNext = offset + rowCount + pageSize;
  return typeof snap === "number" && snap > atLeastNext ? snap : atLeastNext;
}

type ListingResult = Awaited<ReturnType<typeof listProductsUncached>>;

/** Taze süre: bu sürede DB'ye hiç gidilmez. Bayat süre: eski sonuç hemen dönülür, yenileme arka planda. */
/** Marka/model eşleşmesi bu sayının altındaysa listeleme product_fitments'ten başlar. */
const LISTING_FIT_DRIVE_MAX = Number(process.env.LISTING_FIT_DRIVE_MAX || 40_000);
const LISTING_FRESH_MS = 15 * 60_000;
const LISTING_STALE_MS = 6 * 60 * 60_000;
const LISTING_MEM_MAX = 1500;
const listingMem = new Map<string, { fresh: number; stale: number; value: ListingResult }>();
const listingInflight = new Map<string, Promise<ListingResult>>();

/** Aynı anda en fazla N ağır listeleme sorgusu MariaDB'ye gider; fazlası kuyrukta bekler. */
const LISTING_MAX_CONCURRENT = Number(process.env.LISTING_MAX_CONCURRENT || 2);
let listingActive = 0;
const listingWaiters: Array<() => void> = [];
/** Kuyruk doluysa istek 60 sn bekletilmek yerine hemen reddedilir; bellek şişip süreç çökmesin. */
const LISTING_MAX_QUEUE = Number(process.env.LISTING_MAX_QUEUE || 20);
const LISTING_MAX_PAGE = 500;
async function withListingSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (listingActive >= LISTING_MAX_CONCURRENT) {
    if (listingWaiters.length >= LISTING_MAX_QUEUE) throw new Error("Site şu an yoğun: listeleme kuyruğu dolu");
    await new Promise<void>((resolve) => listingWaiters.push(resolve));
  } else {
    listingActive += 1;
  }
  try {
    return await fn();
  } finally {
    const next = listingWaiters.shift();
    if (next) next();
    else listingActive -= 1;
  }
}

function listingCacheKey(query: ListingQuery) {
  return [
    query.tenantId,
    query.brandId ?? "",
    query.modelId ?? "",
    query.categoryId ?? "",
    query.manufacturerId ?? "",
    query.engineId ?? "",
    query.inStock ? "1" : "0",
    query.minPrice ?? "",
    query.maxPrice ?? "",
    query.sort ?? "",
    query.page ?? 1,
    "fitv6-cat-tree",
  ].join("|");
}

function listingMemSet(key: string, value: ListingResult) {
  listingMem.delete(key); // Map sırası = en son yazılan sonda (basit LRU)
  listingMem.set(key, { value, fresh: Date.now() + LISTING_FRESH_MS, stale: Date.now() + LISTING_STALE_MS });
  while (listingMem.size > LISTING_MEM_MAX) {
    const oldest = listingMem.keys().next().value;
    if (oldest === undefined) break;
    listingMem.delete(oldest);
  }
}

function loadListing(key: string, query: ListingQuery): Promise<ListingResult> {
  const running = listingInflight.get(key);
  if (running) return running;
  const p = withListingSlot(() => listProductsUncached(query))
    .then((value) => {
      listingMemSet(key, value);
      return value;
    })
    .finally(() => listingInflight.delete(key));
  listingInflight.set(key, p);
  return p;
}

export async function listProducts(query: ListingQuery) {
  // Çok derin sayfalar yalnızca tarayıcı botlarından gelir ve OFFSET ile yüz binlerce satır tarar.
  if ((query.page ?? 1) > LISTING_MAX_PAGE) {
    return { items: [], total: 0, page: query.page!, pageSize: LISTING_PAGE_SIZE };
  }
  const key = listingCacheKey(query);
  const hit = listingMem.get(key);
  const now = Date.now();
  if (hit && hit.fresh > now) return hit.value;
  if (hit && hit.stale > now) {
    void loadListing(key, query).catch(() => undefined);
    return hit.value;
  }
  if (hit) listingMem.delete(key);
  return loadListing(key, query);
}

async function listProductsUncached(query: ListingQuery) {
  const page = Math.max(1, query.page ?? 1);
  const sort = query.sort ?? LISTING_SORT.RECOMMENDED;
  const offset = (page - 1) * LISTING_PAGE_SIZE;
  const seesAll = await tenantSeesAllCatalog(query.tenantId);
  const visible = tenantVisibleSql(query.tenantId, seesAll);
  const order = listingOrder(sort);

  const conditions = [sellableSql(), visible];
  if (query.manufacturerId) conditions.push(eq(products.manufacturerId, query.manufacturerId));
  if (query.inStock) conditions.push(eq(products.stockStatus, "in_stock"));
  if (query.minPrice != null) conditions.push(gte(products.price, String(query.minPrice)));
  if (query.maxPrice != null) conditions.push(lte(products.price, String(query.maxPrice)));

  let categoryIds: string[] | undefined;
  if (query.categoryId) {
    categoryIds = await categoryFilterIds(query.categoryId);
    if (categoryIds.length === 0) {
      return { items: [], total: 0, page, pageSize: LISTING_PAGE_SIZE };
    }
  }

  const useFitments = Boolean(query.brandId || query.modelId || query.engineId);
  const useCategories = Boolean(categoryIds?.length) && !useFitments;

  // Küçük kategoride stok/fiyat indeksini baştan taramak yüz binlerce satır okur (özellikle eşleşme azsa);
  // kategorideki ürünlerden başlayıp yalnızca onları sıralamak çok daha ucuz.
  const categoryTotal = categoryIds?.length
    ? (await readFacetSnapshot<CategoryFacetSnapshot>(categoryFacetKey(query.tenantId, query.categoryId!)))?.payload
        .productTotal
    : undefined;
  const driveFromCategories =
    typeof categoryTotal === "number" && categoryTotal > 0 && categoryTotal <= LISTING_FIT_DRIVE_MAX;
  const categoryIdSource = () =>
    db
      .selectDistinct({ productId: productCategories.productId })
      .from(productCategories)
      .where(inArray(productCategories.categoryId, categoryIds!))
      .as("listing_cat_ids");

  if (useFitments) {
    // Büyük eşleşme (marka 1M+ ürün): stock indeksi + LIMIT ile EXISTS ucuz; küçük eşleşmede ise
    // indeksi baştan taramak yerine eşleşen ürünlerden başlayıp yalnızca onları sıralamak çok daha hızlı.
    const fitFilters = [
      query.brandId ? eq(productFitments.vehicleBrandId, query.brandId) : undefined,
      query.modelId ? eq(productFitments.vehicleModelId, query.modelId) : undefined,
      query.engineId ? eq(productFitments.vehicleEngineId, query.engineId) : undefined,
    ].filter((c): c is NonNullable<typeof c> => Boolean(c));

    const brandSnapTotal = query.brandId
      ? (await readFacetSnapshot<BrandFacetSnapshot>(brandFacetKey(query.tenantId, query.brandId, query.modelId)))?.payload
          .productTotal
      : undefined;
    // Model/motor daraltması snapshot toplamını yalnızca küçültür; üst sınır olarak güvenlidir.
    const driveFromFitments =
      typeof brandSnapTotal === "number" && brandSnapTotal > 0 && brandSnapTotal <= LISTING_FIT_DRIVE_MAX;

    if (categoryIds?.length && !(driveFromCategories && !driveFromFitments)) {
      conditions.push(sql`exists (
        select 1 from product_categories pc
        where pc.product_id = ${products.id}
          and pc.category_id in (${sql.join(categoryIds.map((id) => sql`${id}`), sql`, `)})
      )`);
    }
    const canUseSnapTotal =
      Boolean(query.brandId) &&
      !query.engineId &&
      !query.manufacturerId &&
      !query.inStock &&
      query.minPrice == null &&
      query.maxPrice == null &&
      !categoryIds?.length;
    const snapTotal = canUseSnapTotal ? brandSnapTotal : undefined;

    let rows;
    if (driveFromFitments) {
      const fitIds = db
        .selectDistinct({ productId: productFitments.productId })
        .from(productFitments)
        .where(and(...fitFilters))
        .as("listing_fit_ids");
      rows = await db
        .select(listingSelect)
        .from(fitIds)
        .innerJoin(products, eq(products.id, fitIds.productId))
        .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
        .where(and(...conditions))
        .orderBy(order)
        .limit(LISTING_PAGE_SIZE)
        .offset(offset);
    } else {
      const fitExists = sql`exists (
        select 1 from product_fitments pf
        where pf.product_id = ${products.id}
          ${query.brandId ? sql`and pf.vehicle_brand_id = ${query.brandId}` : sql``}
          ${query.modelId ? sql`and pf.vehicle_model_id = ${query.modelId}` : sql``}
          ${query.engineId ? sql`and pf.vehicle_engine_id = ${query.engineId}` : sql``}
      )`;
      if (driveFromCategories) {
        const catIds = categoryIdSource();
        rows = await db
          .select(listingSelect)
          .from(catIds)
          .innerJoin(products, eq(products.id, catIds.productId))
          .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
          .where(and(...conditions, fitExists))
          .orderBy(order)
          .limit(LISTING_PAGE_SIZE)
          .offset(offset);
      } else {
        rows = await db
          .select(listingSelect)
          .from(products)
          .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
          .where(and(...conditions, fitExists))
          .orderBy(order)
          .limit(LISTING_PAGE_SIZE)
          .offset(offset);
      }
    }

    return attachListingExtras(rows, resolveListingTotal(snapTotal, offset, rows.length, LISTING_PAGE_SIZE), page);
  }

  if (useCategories) {
    // Büyük kategori: products + EXISTS(category), GROUP BY / DISTINCT yok.
    if (!driveFromCategories) {
      conditions.push(sql`exists (
        select 1 from product_categories pc
        where pc.product_id = ${products.id}
          and pc.category_id in (${sql.join(categoryIds!.map((id) => sql`${id}`), sql`, `)})
      )`);
    }
    const whereClause = and(...conditions);
    const canUseCatSnap =
      Boolean(query.categoryId) &&
      !query.manufacturerId &&
      !query.inStock &&
      query.minPrice == null &&
      query.maxPrice == null;
    const catSnapTotal = canUseCatSnap ? categoryTotal : undefined;

    let pageRows;
    if (driveFromCategories) {
      const catIds = categoryIdSource();
      pageRows = await db
        .select(listingSelect)
        .from(catIds)
        .innerJoin(products, eq(products.id, catIds.productId))
        .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
        .where(whereClause)
        .orderBy(order)
        .limit(LISTING_PAGE_SIZE)
        .offset(offset);
    } else {
      pageRows = await db
        .select(listingSelect)
        .from(products)
        .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
        .where(whereClause)
        .orderBy(order)
        .limit(LISTING_PAGE_SIZE)
        .offset(offset);
    }

    return attachListingExtras(
      pageRows,
      resolveListingTotal(catSnapTotal, offset, pageRows.length, LISTING_PAGE_SIZE),
      page,
    );
  }

  const whereClause = and(...conditions);
  const [rows, countRows] = await Promise.all([
    db
      .select(listingSelect)
      .from(products)
      .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
      .where(whereClause)
      .orderBy(order)
      .limit(LISTING_PAGE_SIZE)
      .offset(offset),
    db
      .select({ value: sql<number>`cast(count(*) as unsigned)` })
      .from(products)
      .where(whereClause),
  ]);
  return attachListingExtras(rows, countRows[0]?.value ?? 0, page);
}

async function attachListingExtras(
  rows: Array<{
    id: string;
    name: string;
    slug: string;
    sku: string;
    price: string;
    compareAtPrice: string | null;
    stockStatus: string;
    manufacturerName: string | null;
    manufacturerLogo: string | null;
    createdAt: Date;
    stockQty: number;
  }>,
  total: number,
  page: number,
) {
  const ids = rows.map((r) => r.id);
  const [imageBy, fitBy] = await Promise.all([
    primaryImagesByProductIds(ids),
    cardFitmentsByProductIds(ids),
  ]);
  return {
    items: rows.map((r) => {
      const fit = fitBy.get(r.id);
      return {
        ...r,
        imageUrl: imageBy.get(r.id) ?? null,
        fitments: fit?.items ?? [],
        fitmentExtra: fit?.extra ?? 0,
      };
    }),
    total: Number(total),
    page,
    pageSize: LISTING_PAGE_SIZE,
  };
}

type BrandFacets = BrandFacetSnapshot;

const BRAND_FACET_TTL_MS = 30 * 60_000;
const brandFacetMem = new Map<string, { exp: number; value: BrandFacets }>();
const EMPTY_BRAND_FACETS: BrandFacets = { categories: [], manufacturers: [], engines: [], productTotal: 0 };

/**
 * Marka/model facet’leri — istek yolunda ağır COUNT/JOIN yok.
 * `catalog_facet_snapshots` (cron: refresh-facets) + process mem.
 * Snapshot yoksa boş döner; sayfa yine açılır, MariaDB doldurulmaz.
 */
export async function listingFacets(tenantId: string, brandId: string, modelId?: string) {
  const memKey = `${tenantId}:${brandId}:${modelId ?? ""}`;
  const hit = brandFacetMem.get(memKey);
  if (hit && hit.exp > Date.now()) return hit.value;

  const snap = await readFacetSnapshot<BrandFacetSnapshot>(brandFacetKey(tenantId, brandId, modelId));
  const value = snap?.payload ?? EMPTY_BRAND_FACETS;
  if (brandFacetMem.size > 400) {
    const now = Date.now();
    for (const [k, v] of brandFacetMem) if (v.exp < now) brandFacetMem.delete(k);
    if (brandFacetMem.size > 400) brandFacetMem.clear();
  }
  brandFacetMem.set(memKey, { value, exp: Date.now() + BRAND_FACET_TTL_MS });
  return value;
}

/** Cron / backfill: canlıda çağrılmaz. Ağır facet + ürün sayısı hesaplayıp snapshot yazar. */
export async function computeAndStoreBrandFacets(tenantId: string, brandId: string, modelId?: string): Promise<BrandFacets> {
  const seesAll = await tenantSeesAllCatalog(tenantId);
  const visible = tenantVisibleSql(tenantId, seesAll);
  const fitScope = [
    eq(productFitments.vehicleBrandId, brandId),
    ...(modelId ? [eq(productFitments.vehicleModelId, modelId)] : []),
  ];
  const sellableScope = [sellableSql(), visible, ...fitScope];

  const fitIds = db
    .selectDistinct({ productId: productFitments.productId })
    .from(productFitments)
    .where(and(...fitScope))
    .as("facet_fit_ids");

  const [catLeaves, mfrs, engines, totalRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        parentId: categories.parentId,
        count: count(sql`distinct ${fitIds.productId}`),
      })
      .from(fitIds)
      .innerJoin(products, eq(products.id, fitIds.productId))
      .innerJoin(productCategories, eq(productCategories.productId, fitIds.productId))
      .innerJoin(categories, eq(categories.id, productCategories.categoryId))
      .where(and(sellableSql(), visible))
      .groupBy(categories.id, categories.name, categories.slug, categories.parentId),
    db
      .select({
        id: manufacturers.id,
        name: manufacturers.name,
        slug: manufacturers.slug,
        logo: manufacturerLogoSql,
      })
      .from(fitIds)
      .innerJoin(products, eq(products.id, fitIds.productId))
      .innerJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
      .where(and(sellableSql(), visible))
      .groupBy(manufacturers.id, manufacturers.name, manufacturers.slug, manufacturers.logoUrl, manufacturers.updatedAt),
    db
      .select({
        id: vehicleEngines.id,
        name: vehicleEngines.name,
        slug: vehicleEngines.slug,
      })
      .from(productFitments)
      .innerJoin(vehicleEngines, eq(productFitments.vehicleEngineId, vehicleEngines.id))
      .innerJoin(products, eq(products.id, productFitments.productId))
      .where(and(...sellableScope))
      .groupBy(vehicleEngines.id, vehicleEngines.name, vehicleEngines.slug),
    db
      .select({ value: sql<number>`cast(count(*) as unsigned)` })
      .from(fitIds)
      .innerJoin(products, eq(products.id, fitIds.productId))
      .where(and(sellableSql(), visible)),
  ]);

  const parentIds = [...new Set(catLeaves.map((c) => c.parentId).filter((id): id is string => Boolean(id)))];
  const parents = parentIds.length
    ? await db.select({ id: categories.id, name: categories.name, slug: categories.slug }).from(categories).where(inArray(categories.id, parentIds))
    : [];
  const parentById = new Map(parents.map((p) => [p.id, p]));
  const rolled = new Map<string, { id: string; name: string; slug: string; count: number }>();
  for (const leaf of catLeaves) {
    const parent = leaf.parentId ? parentById.get(leaf.parentId) : undefined;
    const key = parent?.id ?? leaf.id;
    const add = Number(leaf.count);
    const current = rolled.get(key);
    if (current) current.count += add;
    else {
      rolled.set(key, {
        id: parent?.id ?? leaf.id,
        name: parent?.name ?? leaf.name,
        slug: parent?.slug ?? leaf.slug,
        count: add,
      });
    }
  }
  const cats = [...rolled.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "tr"));
  const value: BrandFacets = {
    categories: cats,
    manufacturers: mfrs,
    engines,
    productTotal: Number(totalRows[0]?.value ?? 0),
  };
  await writeFacetSnapshot(brandFacetKey(tenantId, brandId, modelId), value);
  brandFacetMem.set(`${tenantId}:${brandId}:${modelId ?? ""}`, { value, exp: Date.now() + BRAND_FACET_TTL_MS });
  return value;
}

type CategoryFacets = CategoryFacetSnapshot;

const CATEGORY_FACET_TTL_MS = 30 * 60_000;
const categoryFacetMem = new Map<string, { exp: number; value: CategoryFacets }>();
const EMPTY_CATEGORY_FACETS: CategoryFacets = { manufacturers: [], brands: [], children: [], productTotal: 0 };

/** Kategori facet’leri — istek yolunda COUNT yok; snapshot + mem. */
export async function listingFacetsForCategory(tenantId: string, categoryId: string) {
  const key = `${tenantId}:${categoryId}`;
  const hit = categoryFacetMem.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;
  const snap = await readFacetSnapshot<CategoryFacetSnapshot>(categoryFacetKey(tenantId, categoryId));
  const value = snap?.payload ?? EMPTY_CATEGORY_FACETS;
  if (categoryFacetMem.size > 200) categoryFacetMem.clear();
  categoryFacetMem.set(key, { value, exp: Date.now() + CATEGORY_FACET_TTL_MS });
  return value;
}

/** Cron: kategori facet snapshot’ı hesaplar ve yazar. */
export async function computeAndStoreCategoryFacets(tenantId: string, categoryId: string): Promise<CategoryFacets> {
  const categoryIds = await categoryFilterIds(categoryId);
  if (categoryIds.length === 0) {
    const empty = EMPTY_CATEGORY_FACETS;
    await writeFacetSnapshot(categoryFacetKey(tenantId, categoryId), empty);
    return empty;
  }

  const seesAll = await tenantSeesAllCatalog(tenantId);
  const visible = tenantVisibleSql(tenantId, seesAll);
  const inTheseCategories = inArray(productCategories.categoryId, categoryIds);
  const productCount = sql<number>`cast(count(distinct ${productCategories.productId}) as unsigned)`;

  const mfrsQuery = db
    .select({
      id: manufacturers.id,
      name: manufacturers.name,
      slug: manufacturers.slug,
      logo: manufacturerLogoSql,
      count: productCount,
    })
    .from(productCategories)
    .innerJoin(products, eq(products.id, productCategories.productId))
    .innerJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(and(inTheseCategories, sellableSql(), visible))
    .groupBy(manufacturers.id, manufacturers.name, manufacturers.slug, manufacturers.logoUrl, manufacturers.updatedAt)
    .orderBy(desc(productCount))
    .limit(40);

  const childrenQuery = db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      count: sql<number>`cast(count(distinct ${productCategories.productId}) as unsigned)`,
    })
    .from(categories)
    .innerJoin(productCategories, eq(productCategories.categoryId, categories.id))
    .where(eq(categories.parentId, categoryId))
    .groupBy(categories.id, categories.name, categories.slug)
    .orderBy(desc(sql`count(distinct ${productCategories.productId})`));

  const isLeaf = categoryIds.length === 1;
  const brandsQuery = isLeaf
    ? db
        .select({
          id: vehicleBrands.id,
          name: vehicleBrands.name,
          slug: vehicleBrands.slug,
          count: productCount,
        })
        .from(productCategories)
        .innerJoin(products, eq(products.id, productCategories.productId))
        .innerJoin(productFitments, eq(productFitments.productId, productCategories.productId))
        .innerJoin(vehicleBrands, eq(productFitments.vehicleBrandId, vehicleBrands.id))
        .where(and(inTheseCategories, sellableSql(), visible))
        .groupBy(vehicleBrands.id, vehicleBrands.name, vehicleBrands.slug)
        .orderBy(desc(productCount))
        .limit(40)
    : Promise.resolve([] as { id: string; name: string; slug: string; count: number }[]);

  const totalQuery = db
    .select({ value: sql<number>`cast(count(distinct ${productCategories.productId}) as unsigned)` })
    .from(productCategories)
    .innerJoin(products, eq(products.id, productCategories.productId))
    .where(and(inTheseCategories, sellableSql(), visible));

  const [mfrs, brands, children, totalRows] = await Promise.all([mfrsQuery, brandsQuery, childrenQuery, totalQuery]);

  const value: CategoryFacets = {
    manufacturers: mfrs.map((m) => ({ ...m, count: Number(m.count) })),
    brands: brands.map((b) => ({ ...b, count: Number(b.count) })),
    children: children.map((c) => ({ ...c, count: Number(c.count) })),
    productTotal: Number(totalRows[0]?.value ?? 0),
  };
  await writeFacetSnapshot(categoryFacetKey(tenantId, categoryId), value);
  categoryFacetMem.set(`${tenantId}:${categoryId}`, { value, exp: Date.now() + CATEGORY_FACET_TTL_MS });
  return value;
}

export async function getProductBySlug(tenantId: string, slug: string) {
  const seesAll = await tenantSeesAllCatalog(tenantId);
  const [row] = await db
    .select({
      product: products,
      manufacturerName: manufacturers.name,
      manufacturerLogo: manufacturerLogoSql,
    })
    .from(products)
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(and(
      eq(products.slug, slug),
      sellableSql(),
      tenantVisibleSql(tenantId, seesAll),
    ))
    .limit(1);
  if (!row) return null;

  const [images, oems, cats, fitments] = await Promise.all([
    db.select().from(productImages).where(eq(productImages.productId, row.product.id)),
    db.select().from(productOems).where(eq(productOems.productId, row.product.id)),
    db
      .select({ id: categories.id, name: categories.name, slug: categories.slug })
      .from(productCategories)
      .innerJoin(categories, eq(productCategories.categoryId, categories.id))
      .where(eq(productCategories.productId, row.product.id)),
    db
      .select({
        brandName: vehicleBrands.name,
        brandSlug: vehicleBrands.slug,
        modelName: vehicleModels.name,
        modelSlug: vehicleModels.slug,
        modelId: vehicleModels.id,
        generationName: vehicleGenerations.name,
        engineName: vehicleEngines.name,
        yearFrom: productFitments.yearFrom,
        yearTo: productFitments.yearTo,
      })
      .from(productFitments)
      .innerJoin(vehicleBrands, eq(productFitments.vehicleBrandId, vehicleBrands.id))
      .innerJoin(vehicleModels, eq(productFitments.vehicleModelId, vehicleModels.id))
      .leftJoin(vehicleGenerations, eq(productFitments.vehicleGenerationId, vehicleGenerations.id))
      .leftJoin(vehicleEngines, eq(productFitments.vehicleEngineId, vehicleEngines.id))
      .where(eq(productFitments.productId, row.product.id)),
  ]);

  const visibleOems = oems.filter((o) => !isHiddenOwnCode(row.manufacturerName, row.product.sku, o.normalized));
  return { ...row, images, oems: visibleOems, categories: cats, fitments };
}

export async function relatedProducts(tenantId: string, productId: string, modelId: string | undefined, limit = 8) {
  if (!modelId) return [];
  const seesAll = await tenantSeesAllCatalog(tenantId);
  const rows = await db
    .selectDistinct({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      compareAtPrice: products.compareAtPrice,
      stockStatus: products.stockStatus,
      manufacturerName: manufacturers.name,
      manufacturerLogo: manufacturerLogoSql,
    })
    .from(productFitments)
    .innerJoin(products, eq(products.id, productFitments.productId))
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(
      and(
        tenantVisibleSql(tenantId, seesAll),
        eq(productFitments.vehicleModelId, modelId),
        sellableSql(),
        sql`${products.id} <> ${productId}`,
      ),
    )
    .limit(limit);
  const ids = rows.map((r) => r.id);
  const [imageBy, fitBy] = await Promise.all([
    primaryImagesByProductIds(ids),
    cardFitmentsByProductIds(ids),
  ]);
  return rows.map((r) => {
    const fit = fitBy.get(r.id);
    return {
      ...r,
      imageUrl: imageBy.get(r.id) ?? null,
      fitments: fit?.items ?? [],
      fitmentExtra: fit?.extra ?? 0,
    };
  });
}

/** OEM numarası bu uzunluğun altındaysa (ör. "1234") farklı parçalarla çakışır; eşleştirmede kullanılmaz. */
const MIN_OEM_MATCH_LENGTH = 5;

/**
 * Bu markaların kendi parça numarası vitrinde OEM diye gösterilmez: müşteri o kodla sanayi fiyatını
 * karşılaştırıyor. Gerçek OEM numarası varsa o görünür; arama ve eşleştirme yine her numarayı kullanır.
 */
const HIDE_OWN_CODE_BRANDS = new Set(["KYB"]);

function codeKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

/** Ürünün kendi stok kodu mu ("KYB 344811" → 344811 / KYB344811) ve marka gizleme listesinde mi. */
export function isHiddenOwnCode(brand: string | null | undefined, sku: string, normalized: string): boolean {
  if (!brand || !HIDE_OWN_CODE_BRANDS.has(brand.trim().toUpperCase())) return false;
  const i = sku.indexOf(" ");
  const part = i > 0 ? sku.slice(i + 1) : sku;
  return normalized === codeKey(part) || normalized === codeKey(sku);
}

export async function oemsByProductIds(ids: string[]) {
  const byProduct = new Map<string, string[]>();
  if (ids.length === 0) return byProduct;
  const rows = await db
    .select({
      productId: productOems.productId,
      raw: productOems.raw,
      normalized: productOems.normalized,
      sku: products.sku,
      brand: manufacturers.name,
    })
    .from(productOems)
    .innerJoin(products, eq(products.id, productOems.productId))
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(inArray(productOems.productId, ids));
  const seen = new Set<string>();
  for (const r of rows) {
    if (isHiddenOwnCode(r.brand, r.sku, r.normalized)) continue;
    const key = `${r.productId}:${r.normalized}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byProduct.get(r.productId);
    if (list) list.push(r.raw);
    else byProduct.set(r.productId, [r.raw]);
  }
  return byProduct;
}

export type AlternativeProduct = {
  id: string;
  name: string;
  slug: string;
  price: string;
  compareAtPrice: string | null;
  stockStatus: string;
  manufacturerName: string | null;
  manufacturerLogo: string | null;
  imageUrl: string | null;
  fitments: CardFitmentLink[];
  fitmentExtra: number;
  sharedOem: string;
};

/**
 * Aynı OEM numarasını paylaşan, satıştaki diğer ürünler (alternatif marka / muadil), ucuzdan pahalıya.
 * `ids` içindeki ürünler birbirinin alternatifi olarak dönmez (sepette zaten olanlar tekrar önerilmez).
 */
export async function alternativesByProductIds(tenantId: string, ids: string[], perProduct = 8) {
  const byProduct = new Map<string, AlternativeProduct[]>();
  if (ids.length === 0) return byProduct;
  const seesAll = await tenantSeesAllCatalog(tenantId);
  const src = alias(productOems, "po_src");
  const rows = await db
    .select({
      sourceId: src.productId,
      sharedOem: src.raw,
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      compareAtPrice: products.compareAtPrice,
      stockStatus: products.stockStatus,
      manufacturerName: manufacturers.name,
      manufacturerLogo: manufacturerLogoSql,
    })
    .from(src)
    .innerJoin(productOems, eq(productOems.normalized, src.normalized))
    .innerJoin(products, eq(products.id, productOems.productId))
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(
      and(
        inArray(src.productId, ids),
        sql`char_length(${src.normalized}) >= ${MIN_OEM_MATCH_LENGTH}`,
        notInArray(products.id, ids),
        sellableSql(),
        tenantVisibleSql(tenantId, seesAll),
      ),
    )
    .orderBy(asc(products.price))
    .limit(Math.min(400, ids.length * perProduct * 4));

  const seen = new Set<string>();
  const perSource = new Map<string, number>();
  const picked: typeof rows = [];
  for (const r of rows) {
    const key = `${r.sourceId}:${r.id}`;
    const n = perSource.get(r.sourceId) ?? 0;
    if (seen.has(key) || n >= perProduct) continue;
    seen.add(key);
    perSource.set(r.sourceId, n + 1);
    picked.push(r);
  }
  const altIds = [...new Set(picked.map((r) => r.id))];
  const [imageBy, fitBy] = await Promise.all([
    primaryImagesByProductIds(altIds),
    cardFitmentsByProductIds(altIds),
  ]);
  for (const r of picked) {
    const fit = fitBy.get(r.id);
    const { sourceId, ...rest } = r;
    const alt: AlternativeProduct = {
      ...rest,
      imageUrl: imageBy.get(r.id) ?? null,
      fitments: fit?.items ?? [],
      fitmentExtra: fit?.extra ?? 0,
    };
    const list = byProduct.get(sourceId);
    if (list) list.push(alt);
    else byProduct.set(sourceId, [alt]);
  }
  return byProduct;
}

export async function alternativeCountsByProductIds(tenantId: string, ids: string[]) {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const seesAll = await tenantSeesAllCatalog(tenantId);
  const src = alias(productOems, "po_src");
  const rows = await db
    .select({
      sourceId: src.productId,
      count: sql<number>`cast(count(distinct ${products.id}) as unsigned)`,
    })
    .from(src)
    .innerJoin(productOems, eq(productOems.normalized, src.normalized))
    .innerJoin(products, eq(products.id, productOems.productId))
    .where(
      and(
        inArray(src.productId, ids),
        sql`char_length(${src.normalized}) >= ${MIN_OEM_MATCH_LENGTH}`,
        notInArray(products.id, ids),
        sellableSql(),
        tenantVisibleSql(tenantId, seesAll),
      ),
    )
    .groupBy(src.productId);
  for (const r of rows) counts.set(r.sourceId, Number(r.count));
  return counts;
}

/** Sepet satırları için: üretici, uyumlu araç özeti ve ilk uyumlu model. */
export async function cartProductExtras(ids: string[]) {
  const byProduct = new Map<
    string,
    { manufacturerName: string | null; manufacturerLogo: string | null; fitments: CardFitmentLink[]; fitmentExtra: number }
  >();
  if (ids.length === 0) return { byProduct, firstModelId: undefined as string | undefined };
  const [mfrRows, fitBy, models] = await Promise.all([
    db
      .select({ id: products.id, manufacturerName: manufacturers.name, manufacturerLogo: manufacturerLogoSql })
      .from(products)
      .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
      .where(inArray(products.id, ids)),
    cardFitmentsByProductIds(ids),
    db
      .select({ productId: productFitments.productId, modelId: productFitments.vehicleModelId })
      .from(productFitments)
      .where(inArray(productFitments.productId, ids))
      .limit(200),
  ]);
  for (const r of mfrRows) {
    const fit = fitBy.get(r.id);
    byProduct.set(r.id, {
      manufacturerName: r.manufacturerName,
      manufacturerLogo: r.manufacturerLogo,
      fitments: fit?.items ?? [],
      fitmentExtra: fit?.extra ?? 0,
    });
  }
  const firstModelId = ids.map((id) => models.find((m) => m.productId === id)?.modelId).find(Boolean);
  return { byProduct, firstModelId };
}

const FEATURED_SNAPSHOT_TTL_MS = 6 * 60 * 60_000;
const featuredInflight = new Map<string, Promise<string[]>>();

/**
 * Vitrin ürün ID'leri: 1M satırlık stok sıralaması (~15 sn) her süreç/yeniden başlatmada tekrarlanmasın.
 * Sonuç `catalog_facet_snapshots` içinde süreçler arası paylaşılır; bayatsa eski liste dönülür,
 * yenileme arka planda ve tek seferde yapılır.
 */
async function featuredProductIds(tenantId: string, limit: number): Promise<string[]> {
  // "img": yalnızca görseli olan ürünler; eski (görselsiz olabilen) kayıt kullanılmasın.
  const key = `featured-img:${tenantId}:${limit}`;
  const refresh = () => {
    const running = featuredInflight.get(key);
    if (running) return running;
    const p = (async () => {
      const seesAll = await tenantSeesAllCatalog(tenantId);
      const rows = await db
        .select({ id: products.id })
        .from(products)
        .where(and(sellableSql(), hasImageSql(), tenantVisibleSql(tenantId, seesAll)))
        .orderBy(desc(products.stockQty), desc(products.updatedAt))
        .limit(limit);
      const ids = rows.map((r) => r.id);
      if (ids.length > 0) await writeFacetSnapshot(key, { ids });
      return ids;
    })().finally(() => featuredInflight.delete(key));
    featuredInflight.set(key, p);
    return p;
  };

  const snap = await readFacetSnapshot<{ ids: string[] }>(key);
  if (snap?.payload.ids?.length) {
    if (Date.now() - snap.updatedAt.getTime() > FEATURED_SNAPSHOT_TTL_MS) void refresh().catch(() => undefined);
    return snap.payload.ids;
  }
  return refresh();
}

export async function featuredProducts(tenantId: string, limit = 8) {
  return cardProductsByIds(await featuredProductIds(tenantId, limit));
}

/**
 * Son 30 günde en çok ziyaretçinin açtığı ürünler (görseli olanlar), ilgi sırasıyla.
 * Ziyaretçi kaydı yalnızca analitik çerezine izin verenlerden gelir.
 */
export async function mostViewedProducts(tenantId: string, limit = 32) {
  let paths: { path: string }[] = [];
  try {
    const [found] = await pool.query(
      `select path from visitor_events
        where tenant_id = ? and type = 'product' and path like '/urun/%' and created_at >= now() - interval 30 day
        group by path order by count(distinct session_id) desc, path limit ?`,
      [tenantId, limit * 2],
    );
    paths = found as { path: string }[];
  } catch {
    return [];
  }
  const slugs = paths.map((r) => decodeURIComponent(r.path.slice("/urun/".length).split(/[?#]/)[0]!)).filter(Boolean);
  if (slugs.length === 0) return [];
  const seesAll = await tenantSeesAllCatalog(tenantId);
  const rows = await db
    .select({ id: products.id, slug: products.slug })
    .from(products)
    .where(and(inArray(products.slug, slugs), sellableSql(), hasImageSql(), tenantVisibleSql(tenantId, seesAll)));
  const idBySlug = new Map(rows.map((r) => [r.slug, r.id]));
  const ids = slugs.map((slug) => idBySlug.get(slug)).filter((id): id is string => Boolean(id));
  return cardProductsByIds(ids.slice(0, limit));
}

async function cardProductsByIds(orderedIds: string[]) {
  if (orderedIds.length === 0) return [];
  const found = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      compareAtPrice: products.compareAtPrice,
      sku: products.sku,
      manufacturerName: manufacturers.name,
      manufacturerLogo: manufacturerLogoSql,
      stockStatus: products.stockStatus,
    })
    .from(products)
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(and(inArray(products.id, orderedIds), sellableSql()));
  const byId = new Map(found.map((r) => [r.id, r]));
  const rows = orderedIds.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  const ids = rows.map((r) => r.id);
  const [imageBy, fitBy] = await Promise.all([
    primaryImagesByProductIds(ids),
    cardFitmentsByProductIds(ids),
  ]);
  return rows.map((r) => {
    const fit = fitBy.get(r.id);
    return {
      ...r,
      imageUrl: imageBy.get(r.id) ?? null,
      fitments: fit?.items ?? [],
      fitmentExtra: fit?.extra ?? 0,
    };
  });
}

export async function listPopularCategories(limit = 8) {
  return db.select().from(categories).where(and(eq(categories.isActive, true), isNull(categories.parentId))).orderBy(asc(categories.sortOrder)).limit(limit);
}

function escapeLike(value: string): string {
  return value.replace(/[%_\\]/g, "");
}

/** Kelimeleri sıradan bağımsız AND ile aramak için tokenize et. */
export function searchTokens(q: string): string[] {
  return q
    .trim()
    .split(/[\s,;/|]+/)
    .map((t) => escapeLike(t.trim()))
    .filter((t) => t.length >= 2)
    .slice(0, 6);
}

/**
 * Aranan metinden OEM anahtarları: tamamı ve parçaları. Tedarikçi ekranlarında "31690986-32296297"
 * gibi birden fazla numara tireyle yan yana yazılır; veritabanında ayrı satırlardır. Tireyle bölme yalnızca
 * her parça en az 5 karakterse yapılır ("1K0-615-301" bölünmez).
 */
export function oemSearchKeys(query: string): string[] {
  const norm = (v: string) => v.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const keys = new Set<string>();
  const whole = norm(query);
  if (whole.length >= 5) keys.add(whole);
  for (const chunk of query.split(/[\s,;/|]+/)) {
    if (norm(chunk).length >= 5) keys.add(norm(chunk));
    const parts = chunk.split("-").map((x) => x.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every((x) => norm(x).length >= 5)) for (const x of parts) keys.add(norm(x));
  }
  return [...keys].slice(0, 8);
}

/**
 * Bitişik yazılan parça numarası ("BK216D315BA") ürün adında boşluklu durabilir ("BK21 6D315 BA").
 * Sorgu numaraya benziyorsa bitişik hali ve adda aday bulmaya yarayan ilk grup olasılıkları döner.
 */
export function compactCodeSearch(query: string): { code: string; words: string[] } | null {
  const chunks = query.split(/[\s,;/|._-]+/).filter(Boolean);
  if (!chunks.every((c) => /^[a-zA-Z0-9]+$/.test(c) && (c.length <= 3 || /\d/.test(c)))) return null;
  const code = chunks.join("").toUpperCase();
  if (code.length < 8 || code.length > 24 || code.replace(/\D/g, "").length < 4) return null;
  // Mercedes'te baştaki tek harf ayrı yazılır ("A 000 420 17 20").
  const starts = /^[A-Z]\d/.test(code) ? [0, 1] : [0];
  const words = new Set<string>([code]);
  for (const from of starts) for (let len = 3; len <= 6; len += 1) words.add(code.slice(from, from + len));
  return { code, words: [...words] };
}

/** Ürün adı, ayraçları atılmış halde (compactCodeSearch ile karşılaştırmak için). */
const compactName = (column: string) => `replace(replace(replace(replace(${column}, ' ', ''), '-', ''), '.', ''), '/', '')`;

const CONSONANT_END = /[bcçdfgğhjklmnprsştvyzqwx]$/;

/**
 * Türkçe ek budama: "diski" → "disk", "balatası" → "balata", "hortumu" → "hortum".
 * Kök her zaman kelimenin önekidir; LIKE '%kök%' aramayı sadece genişletir.
 */
export function stemToken(token: string): string {
  const t = token.toLocaleLowerCase("tr-TR");
  if (t.length > 6 && /(ları|leri|lari)$/.test(t)) return t.slice(0, -4);
  if (t.length >= 6 && /(sı|si|su|sü)$/.test(t)) return t.slice(0, -2);
  if (t.length >= 5 && /[ıiuü]$/.test(t) && CONSONANT_END.test(t.slice(0, -1))) return t.slice(0, -1);
  return t;
}

/** Kelime başında eşleşen araç markası/modeli ve üretici id'leri (çok genel kelimeler atlanır). */
async function entityIdsForToken(token: string) {
  if (token.length < 3) return { brandIds: [], modelIds: [], mfrIds: [] };
  const starts = `${token}%`;
  const wordStarts = `% ${token}%`;
  const [brands, models, mfrs] = await Promise.all([
    db.select({ id: vehicleBrands.id }).from(vehicleBrands)
      .where(or(sql`${vehicleBrands.name} like ${starts}`, sql`${vehicleBrands.name} like ${wordStarts}`))
      .limit(21),
    db.select({ id: vehicleModels.id }).from(vehicleModels)
      .where(or(sql`${vehicleModels.name} like ${starts}`, sql`${vehicleModels.name} like ${wordStarts}`))
      .limit(201),
    db.select({ id: manufacturers.id }).from(manufacturers)
      .where(or(sql`${manufacturers.name} like ${starts}`, sql`${manufacturers.name} like ${wordStarts}`))
      .limit(21),
  ]);
  return {
    brandIds: brands.length <= 20 ? brands.map((r) => r.id) : [],
    modelIds: models.length <= 200 ? models.map((r) => r.id) : [],
    mfrIds: mfrs.length <= 20 ? mfrs.map((r) => r.id) : [],
  };
}

export type CatalogSearchHit = {
  id: string;
  title: string;
  slug: string;
  sku: string;
  price: string;
  manufacturer: string | null;
  manufacturerLogo: string | null;
  stockStatus: string;
  thumbnail: string | null;
};

/*
 * Site araması (Meilisearch yokken). Önce product_search tablosundaki tam metin indeksiyle birkaç yüz
 * aday ürün bulunur, sonra yalnızca bunlar sıralanır (ensure-product-search.ts). Tablo/indeks yoksa
 * (ör. yerel ortam) eski LIKE taramasına düşülür; o tarama 1,4 milyon üründe 10-25 sn sürebildiği için
 * daha uzun süre sınırı alır. Her durumda: sonuçlar önbelleğe alınır, aynı arama aynı anda bir kez
 * çalışır, aynı anda en fazla SEARCH_MAX_CONCURRENT arama çalışır ve sorgular süre sınırını aşarsa
 * MariaDB onları durdurur (sonuç boş döner). Canlı aramada tarayıcının iptali sunucudaki sorguyu durdurmaz.
 */
const SEARCH_TIMEOUT_S = 4;
const LEGACY_SEARCH_TIMEOUT_S = 20;
const SEARCH_CANDIDATES = 300;
const SEARCH_MAX_CONCURRENT = 2;
const SEARCH_MAX_QUEUE = 10;
/** Tam metin tablosu yoksa her aramada yeniden denenmez. */
let fulltextUnavailableUntil = 0;
const SEARCH_CACHE_TTL_MS = 10 * 60_000;
const SEARCH_CACHE_MAX = 500;
const searchCache = new Map<string, { at: number; hits: CatalogSearchHit[] }>();
const searchInFlight = new Map<string, Promise<CatalogSearchHit[]>>();
let searchRunning = 0;
const searchWaiters: Array<() => void> = [];

async function withSearchSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (searchRunning >= SEARCH_MAX_CONCURRENT && searchWaiters.length >= SEARCH_MAX_QUEUE) {
    throw new Error("Site şu an yoğun: arama kuyruğu dolu");
  }
  if (searchRunning >= SEARCH_MAX_CONCURRENT) await new Promise<void>((resolve) => searchWaiters.push(resolve));
  searchRunning += 1;
  try {
    return await fn();
  } finally {
    searchRunning -= 1;
    searchWaiters.shift()?.();
  }
}

const SEARCH_FIELDS = ["id", "title", "slug", "sku", "price", "manufacturer", "manufacturerLogo", "stockStatus", "thumbnail"] as const;

export async function searchCatalog(tenantId: string, q: string, limit = 8): Promise<CatalogSearchHit[]> {
  const query = q.trim().replace(/\s+/g, " ");
  if (query.length < 2 || searchTokens(query).length === 0) return [];
  const key = `${tenantId}|${limit}|${query.toLocaleLowerCase("tr-TR")}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL_MS) return cached.hits;
  const pending = searchInFlight.get(key);
  if (pending) return pending;
  const run = withSearchSlot(async (): Promise<SearchAttempt<CatalogSearchHit>> => {
    if (Date.now() >= fulltextUnavailableUntil) {
      try {
        return await runSearchAttempts(() => searchCatalogFulltext(tenantId, query, limit));
      } catch (err) {
        const errno = (err as { errno?: number }).errno;
        // 1146: tablo yok, 1191: tam metin indeksi yok → eski taramaya düş.
        if (errno !== 1146 && errno !== 1191) throw err;
        fulltextUnavailableUntil = Date.now() + 10 * 60_000;
      }
    }
    const built = await buildCatalogSearch(tenantId, query, limit);
    if (!built) return { hits: [], partial: false };
    const { sql: text, params } = built.select.toSQL();
    try {
      return { hits: mapSearchRows(await timedRows(text, params, LEGACY_SEARCH_TIMEOUT_S)), partial: false };
    } catch (err) {
      if ((err as { errno?: number }).errno !== 1969) throw err;
      // Eski tarama pahalı: boş sonuç saklanır ki aynı arama tekrar tekrar yüklenmesin.
      return { hits: [], partial: false };
    }
  })
    .then(({ hits, partial }) => {
      // Süreye takılmış (eksik) sonuç saklanmaz; yoksa 10 dakika "sonuç yok" görünür.
      if (!partial) {
        if (searchCache.size >= SEARCH_CACHE_MAX) searchCache.delete(searchCache.keys().next().value!);
        searchCache.set(key, { at: Date.now(), hits });
      }
      return hits;
    })
    .finally(() => searchInFlight.delete(key));
  searchInFlight.set(key, run);
  return run;
}

/** Sorguyu süre sınırıyla çalıştırır (MariaDB süre dolunca durdurur, errno 1969); satırlar dizi olarak döner. */
async function timedRows(text: string, params: unknown[], seconds: number): Promise<unknown[][]> {
  const [rows] = await pool.query({ sql: `SET STATEMENT max_statement_time=${seconds} FOR ${text}`, values: params, rowsAsArray: true });
  return rows as unknown[][];
}

function mapSearchRows(rows: unknown[][]): CatalogSearchHit[] {
  return rows.map((r) => Object.fromEntries(SEARCH_FIELDS.map((f, i) => [f, r[i] ?? null])) as CatalogSearchHit);
}

/** Tam metin araması için kelime: yalnızca harf/rakam (boolean mod işleçleri temizlenir). */
function fulltextTerm(token: string): string {
  return stemToken(token).replace(/[^\p{L}\p{N}]+/gu, "");
}

/** "+fren* +balata*": tüm kelimeler kelime başında geçmeli. InnoDB 3 harften kısa kelimeleri indekslemez. */
function fulltextExpr(terms: string[]): string {
  return terms
    .filter((t) => t.length >= 3)
    .map((t) => `+${t}*`)
    .join(" ");
}

async function searchCatalogFulltext(tenantId: string, query: string, limit: number): Promise<SearchAttempt<CatalogSearchHit>> {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return { hits: [], partial: false };
  const terms = tokens.map(fulltextTerm);
  const [seesAll, entityIds] = await Promise.all([tenantSeesAllCatalog(tenantId), Promise.all(tokens.map((t) => entityIdsForToken(t)))]);
  const ids = new Set<string>();
  let partial = false;
  /** Süre dolan sorgu (errno 1969) diğerlerinin bulduklarını silmez. */
  const withinTime = async (text: string, params: unknown[]) => {
    try {
      return await timedRows(text, params, SEARCH_TIMEOUT_S);
    } catch (err) {
      if ((err as { errno?: number }).errno !== 1969) throw err;
      partial = true;
      return [];
    }
  };
  const collect = async (text: string, params: unknown[]) => {
    for (const [id] of await withinTime(text, params)) ids.add(String(id));
  };
  const jobs: Promise<void>[] = [];

  // 1. Ad/stok kodunda tüm kelimeler.
  const all = fulltextExpr(terms);
  if (all) {
    jobs.push(
      collect(
        `select product_id from product_search where match(name, sku) against(? in boolean mode) limit ${SEARCH_CANDIDATES}`,
        [all],
      ),
    );
  }

  // 2. Araç modeli/markası geçiyorsa ("octavia amortisör"): o araca uyumlu ürünlerde kalan kelimeler.
  //    Başbuğ adlarında model, Altay adlarında marka yazmadığı için ad tek başına yetmiyor.
  const vehicleTokens = new Set(entityIds.flatMap((e, i) => (e.modelIds.length || e.brandIds.length ? [i] : [])));
  const vehicleIdx = entityIds.findIndex((e) => e.modelIds.length > 0);
  const pick = vehicleIdx >= 0 ? vehicleIdx : entityIds.findIndex((e) => e.brandIds.length > 0);
  if (pick >= 0) {
    const e = entityIds[pick]!;
    const byModel = e.modelIds.length > 0;
    const vehicleIds = byModel ? e.modelIds : e.brandIds;
    const rest = fulltextExpr(terms.filter((_, i) => !vehicleTokens.has(i)));
    jobs.push(
      collect(
        `select pf.product_id from product_fitments pf
           ${rest ? "join product_search ps on ps.product_id = pf.product_id" : ""}
          where pf.${byModel ? "vehicle_model_id" : "vehicle_brand_id"} in (${vehicleIds.map(() => "?").join(", ")})
            ${rest ? "and match(ps.name, ps.sku) against(? in boolean mode)" : ""}
          limit ${SEARCH_CANDIDATES}`,
        rest ? [...vehicleIds, rest] : vehicleIds,
      ),
    );
  }

  // 3. Üretici geçiyorsa ("bosch filtre"): o üreticinin ürünlerinde kalan kelimeler.
  const mfrIdx = entityIds.findIndex((e) => e.mfrIds.length > 0);
  if (mfrIdx >= 0) {
    const mfrIds = entityIds[mfrIdx]!.mfrIds;
    const rest = fulltextExpr(terms.filter((_, i) => i !== mfrIdx && !vehicleTokens.has(i)));
    jobs.push(
      collect(
        `select p.id from products p
           ${rest ? "join product_search ps on ps.product_id = p.id" : ""}
          where p.status = 'active' and p.manufacturer_id in (${mfrIds.map(() => "?").join(", ")})
            ${rest ? "and match(ps.name, ps.sku) against(? in boolean mode)" : ""}
          limit ${SEARCH_CANDIDATES}`,
        rest ? [...mfrIds, rest] : mfrIds,
      ),
    );
  }

  // 4. Stok kodu (tam veya başı) ve OEM numarası.
  if (!query.includes(" ") && query.length >= 3) {
    jobs.push(collect(`select id from products where sku = ? or sku like ? limit 50`, [query, `${escapeLike(query)}%`]));
  }
  const oemKeys = oemSearchKeys(query);
  if (oemKeys.length > 0) {
    jobs.push(
      collect(
        `select product_id from product_oems where normalized in (${oemKeys.map(() => "?").join(", ")}) limit 50`,
        oemKeys,
      ),
    );
  }

  // 5. Adda boşluklu yazılmış numara, bitişik arandığında.
  const compact = compactCodeSearch(query);
  if (compact) {
    jobs.push(
      collect(
        `select product_id from product_search
          where match(name, sku) against(? in boolean mode) and ${compactName("name")} like ? limit 50`,
        [compact.words.join(" "), `%${compact.code}%`],
      ),
    );
  }

  await Promise.all(jobs);
  if (ids.size === 0) return { hits: [], partial };

  // Adaylar eskisi gibi sıralanır: adla eşleşen kelime sayısı, fiyat, stok, ad.
  const namePatterns = tokens.map((t) => `%${stemToken(t)}%`);
  const nameHits = sql.join(
    namePatterns.map((p) => sql`(case when ${products.name} like ${p} then 1 else 0 end)`),
    sql` + `,
  );
  // Tam metin indeksinin almadığı kısa kelimeler (ör. "on", "12") aday kümesinde süzülür.
  const shortConds = tokens
    .filter((_, i) => terms[i]!.length < 3)
    .map((t) => or(sql`${products.name} like ${`%${t}%`}`, sql`${products.sku} like ${`%${t}%`}`)!);
  const select = db
    .select({
      id: products.id,
      title: products.name,
      slug: products.slug,
      sku: products.sku,
      price: products.price,
      manufacturer: manufacturers.name,
      manufacturerLogo: manufacturerLogoSql,
      stockStatus: products.stockStatus,
      thumbnail: sql<string | null>`(select pi.url from product_images pi where pi.product_id = ${products.id} order by pi.sort_order limit 1)`,
    })
    .from(products)
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(and(inArray(products.id, [...ids]), sellableSql(), tenantVisibleSql(tenantId, seesAll), ...shortConds))
    .orderBy(sql`(${nameHits}) desc`, asc(products.price), desc(products.stockQty), asc(products.name))
    .limit(limit);
  const { sql: text, params } = select.toSQL();
  const hits = mapSearchRows(await withinTime(text, params));
  return { hits, partial };
}

async function buildCatalogSearch(tenantId: string, query: string, limit: number) {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return null;

  const [seesAll, entityIds] = await Promise.all([
    tenantSeesAllCatalog(tenantId),
    Promise.all(tokens.map((t) => entityIdsForToken(t))),
  ]);
  const oemKeys = oemSearchKeys(query);
  const matchOem =
    oemKeys.length > 0
      ? sql`exists (
          select 1 from product_oems po
          where po.product_id = ${products.id}
            and po.normalized in (${sql.join(oemKeys.map((k) => sql`${k}`), sql`, `)})
        )`
      : sql`false`;
  const compact = compactCodeSearch(query);
  const matchCompactName = compact
    ? sql`${sql.raw(compactName("products.name"))} like ${`%${compact.code}%`}`
    : sql`false`;

  // Her kelime (sıra önemsiz) ad/SKU'da geçmeli ya da ürünün uyumlu olduğu
  // araç markası/modeli veya üretici markası olmalı. Başbuğ adlarında model,
  // Altay adlarında marka ("NISSAN") yazmadığı için ad tek başına yetmiyor.
  const namePatterns = tokens.map((token) => `%${stemToken(token)}%`);
  const tokenConds = tokens.map((_, i) => {
    const pattern = namePatterns[i]!;
    const { brandIds, modelIds, mfrIds } = entityIds[i]!;
    const conds = [
      sql`${products.name} like ${pattern}`,
      sql`${products.sku} like ${pattern}`,
    ];
    if (brandIds.length) {
      conds.push(sql`${products.id} in (
        select pf.product_id from product_fitments pf where pf.vehicle_brand_id in (${sql.join(brandIds.map((id) => sql`${id}`), sql`, `)})
      )`);
    }
    if (modelIds.length) {
      conds.push(sql`${products.id} in (
        select pf.product_id from product_fitments pf where pf.vehicle_model_id in (${sql.join(modelIds.map((id) => sql`${id}`), sql`, `)})
      )`);
    }
    if (mfrIds.length) conds.push(inArray(products.manufacturerId, mfrIds));
    return or(...conds)!;
  });
  const nameHits = sql.join(
    namePatterns.map((p) => sql`(case when ${products.name} like ${p} then 1 else 0 end)`),
    sql` + `,
  );

  // Sütun sırası SEARCH_FIELDS ile aynı olmalı (sonuç satırları dizi olarak okunur).
  const select = db
    .select({
      id: products.id,
      title: products.name,
      slug: products.slug,
      sku: products.sku,
      price: products.price,
      manufacturer: manufacturers.name,
      manufacturerLogo: manufacturerLogoSql,
      stockStatus: products.stockStatus,
      thumbnail: sql<string | null>`(select pi.url from product_images pi where pi.product_id = ${products.id} order by pi.sort_order limit 1)`,
    })
    .from(products)
    .leftJoin(manufacturers, eq(products.manufacturerId, manufacturers.id))
    .where(
      and(
        sellableSql(),
        tenantVisibleSql(tenantId, seesAll),
        or(and(...tokenConds), eq(products.sku, query), matchOem, matchCompactName),
      ),
    )
    .orderBy(
      sql`(${nameHits}) desc`,
      asc(products.price),
      desc(products.stockQty),
      asc(products.name),
    )
    .limit(limit);
  // Drizzle sorgusu "thenable"dır: async fonksiyondan doğrudan dönerse çalıştırılır; bu yüzden nesne içinde dönülür.
  return { select };
}
