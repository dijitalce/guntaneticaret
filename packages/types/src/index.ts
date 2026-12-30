export const TENANT_STATUS = {
  DRAFT: "draft",
  ACTIVE: "active",
  MAINTENANCE: "maintenance",
} as const;
export type TenantStatus = (typeof TENANT_STATUS)[keyof typeof TENANT_STATUS];

export const VISIBILITY_MODE = {
  ALL: "ALL",
  GROUPS: "GROUPS",
  BRANDS: "BRANDS",
  CUSTOM: "CUSTOM",
} as const;
export type VisibilityMode = (typeof VISIBILITY_MODE)[keyof typeof VISIBILITY_MODE];

export const CATALOG_RULE_KIND = {
  INCLUDE_GROUP: "include_group",
  INCLUDE_BRAND: "include_brand",
  INCLUDE_CATEGORY: "include_category",
  INCLUDE_PRODUCT: "include_product",
  EXCLUDE_BRAND: "exclude_brand",
  EXCLUDE_CATEGORY: "exclude_category",
  EXCLUDE_PRODUCT: "exclude_product",
} as const;
export type CatalogRuleKind = (typeof CATALOG_RULE_KIND)[keyof typeof CATALOG_RULE_KIND];

export const PRODUCT_STATUS = {
  ACTIVE: "active",
  INACTIVE: "inactive",
  MISSING_FROM_FEED: "missing_from_feed",
} as const;
export type ProductStatus = (typeof PRODUCT_STATUS)[keyof typeof PRODUCT_STATUS];

export const PRODUCT_SOURCE = {
  XML: "xml",
  MANUAL: "manual",
} as const;
export type ProductSource = (typeof PRODUCT_SOURCE)[keyof typeof PRODUCT_SOURCE];

export const STOCK_STATUS = {
  IN_STOCK: "in_stock",
  OUT_OF_STOCK: "out_of_stock",
  BACKORDER: "backorder",
} as const;
export type StockStatus = (typeof STOCK_STATUS)[keyof typeof STOCK_STATUS];

export const ORDER_STATUS = {
  PENDING_PAYMENT: "pending_payment",
  PAID: "paid",
  PREPARING: "preparing",
  SHIPPED: "shipped",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  REFUNDED: "refunded",
} as const;
export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const PAYMENT_METHOD = {
  BANK_TRANSFER: "bank_transfer",
  CREDIT_CARD: "credit_card",
} as const;
export type PaymentMethod = (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

export const PAYMENT_STATUS = {
  AWAITING: "awaiting",
  CONFIRMED: "confirmed",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
} as const;
export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export const IMPORT_RUN_STATUS = {
  QUEUED: "queued",
  RUNNING: "running",
  COMPLETED: "completed",
  COMPLETED_WITH_WARNINGS: "completed_with_warnings",
  FAILED: "failed",
} as const;
export type ImportRunStatus = (typeof IMPORT_RUN_STATUS)[keyof typeof IMPORT_RUN_STATUS];

export const LISTING_SORT = {
  RECOMMENDED: "recommended",
  PRICE_ASC: "price_asc",
  PRICE_DESC: "price_desc",
  NEW: "new",
  BESTSELLER: "bestseller",
} as const;
export type ListingSort = (typeof LISTING_SORT)[keyof typeof LISTING_SORT];

export const ADMIN_PERMISSION = {
  DASHBOARD_READ: "dashboard.read",
  CATALOG_READ: "catalog.read",
  CATALOG_WRITE: "catalog.write",
  TENANT_READ: "tenant.read",
  TENANT_WRITE: "tenant.write",
  ORDER_READ: "order.read",
  ORDER_WRITE: "order.write",
  CUSTOMER_READ: "customer.read",
  MARKETING_WRITE: "marketing.write",
  CONTENT_WRITE: "content.write",
  INTEGRATION_WRITE: "integration.write",
  SYSTEM_WRITE: "system.write",
  AUDIT_READ: "audit.read",
} as const;
export type AdminPermission = (typeof ADMIN_PERMISSION)[keyof typeof ADMIN_PERMISSION];

export const ADMIN_ROLE = {
  SUPER_ADMIN: "super_admin",
  CATALOG_MANAGER: "catalog_manager",
  ORDER_MANAGER: "order_manager",
  CONTENT_MANAGER: "content_manager",
  TENANT_MANAGER: "tenant_manager",
  VIEWER: "viewer",
} as const;
export type AdminRole = (typeof ADMIN_ROLE)[keyof typeof ADMIN_ROLE];

export const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  super_admin: Object.values(ADMIN_PERMISSION),
  catalog_manager: [
    ADMIN_PERMISSION.DASHBOARD_READ,
    ADMIN_PERMISSION.CATALOG_READ,
    ADMIN_PERMISSION.CATALOG_WRITE,
  ],
  order_manager: [
    ADMIN_PERMISSION.DASHBOARD_READ,
    ADMIN_PERMISSION.ORDER_READ,
    ADMIN_PERMISSION.ORDER_WRITE,
    ADMIN_PERMISSION.CUSTOMER_READ,
  ],
  content_manager: [
    ADMIN_PERMISSION.DASHBOARD_READ,
    ADMIN_PERMISSION.CONTENT_WRITE,
    ADMIN_PERMISSION.MARKETING_WRITE,
  ],
  tenant_manager: [
    ADMIN_PERMISSION.DASHBOARD_READ,
    ADMIN_PERMISSION.TENANT_READ,
    ADMIN_PERMISSION.TENANT_WRITE,
  ],
  viewer: [
    ADMIN_PERMISSION.DASHBOARD_READ,
    ADMIN_PERMISSION.CATALOG_READ,
    ADMIN_PERMISSION.TENANT_READ,
    ADMIN_PERMISSION.ORDER_READ,
    ADMIN_PERMISSION.CUSTOMER_READ,
    ADMIN_PERMISSION.AUDIT_READ,
  ],
};

export const THEME_TOKEN_KEYS = [
  "primary",
  "secondary",
  "accent",
  "background",
  "foreground",
  "border",
  "muted",
  "mutedForeground",
  "card",
  "destructive",
  "radius",
  "font",
] as const;
export type ThemeTokenKey = (typeof THEME_TOKEN_KEYS)[number];

export type ThemeTokens = Record<ThemeTokenKey, string>;

export const DEFAULT_THEME_TOKENS: ThemeTokens = {
  primary: "#b42318",
  secondary: "#1f2937",
  accent: "#c2410c",
  background: "#f7f5f2",
  foreground: "#16181d",
  border: "#d9d4cc",
  muted: "#ece8e1",
  mutedForeground: "#5c5f66",
  card: "#ffffff",
  destructive: "#b42318",
  radius: "0.5rem",
  font: "Inter, ui-sans-serif, system-ui, sans-serif",
};

export type ResolvedTenant = {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  visibilityMode: VisibilityMode;
  hostname: string;
  canonicalHost: string;
};

export type TenantPublicConfig = {
  tenant: ResolvedTenant;
  siteName: string;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  placeholderImageUrl: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  theme: ThemeTokens;
  defaultMetaTitle: string | null;
  defaultMetaDescription: string | null;
  ogImageUrl: string | null;
  gaId: string | null;
  gtmId: string | null;
  customScripts: string | null;
  headerHtml?: string | null;
  footerHtml?: string | null;
  allCatalogUrl: string | null;
  seoContent: string | null;
  /** Önbellekteki eski kayıtlarda bulunmayabilir. */
  seoTitleTemplate?: string | null;
  social?: Record<string, string>;
};

/** tenant_settings.social_json içindeki sosyal medya anahtarları. */
export const SOCIAL_LINKS = [
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/…" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/…" },
  { key: "x", label: "X (Twitter)", placeholder: "https://x.com/…" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@…" },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@…" },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/company/…" },
  { key: "sahibinden", label: "Sahibinden mağazası", placeholder: "https://magazaadi.sahibinden.com" },
] as const;

/** tenant_settings.social_json içindeki kayan duyuru çubuğu anahtarları. Metin satır satır mesajlardır. */
export const ANNOUNCEMENT_KEYS = {
  text: "announcementText",
  bg: "announcementBg",
  fg: "announcementFg",
} as const;

export const DEFAULT_ANNOUNCEMENT_COLORS = { bg: "#c8735a", fg: "#ffffff" } as const;

export type Announcement = { messages: string[]; bg: string; fg: string };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function announcementFromSocial(social: Record<string, string> | null | undefined): Announcement {
  const messages = (social?.[ANNOUNCEMENT_KEYS.text] ?? "")
    .split("\n")
    .map((m) => m.trim())
    .filter(Boolean);
  const bg = social?.[ANNOUNCEMENT_KEYS.bg] ?? "";
  const fg = social?.[ANNOUNCEMENT_KEYS.fg] ?? "";
  return {
    messages,
    bg: HEX_COLOR.test(bg) ? bg : DEFAULT_ANNOUNCEMENT_COLORS.bg,
    fg: HEX_COLOR.test(fg) ? fg : DEFAULT_ANNOUNCEMENT_COLORS.fg,
  };
}

/** tenant_settings.social_json içindeki SEO anahtarları. */
export const SEO_SOCIAL_KEYS = {
  googleVerification: "googleVerification",
  bingVerification: "bingVerification",
  /** "1": sahiplik DNS kaydıyla (veya Bing'de Search Console içe aktarımıyla) doğrulandı; meta kodu gerekmez. */
  googleDnsVerified: "googleDnsVerified",
  bingDnsVerified: "bingDnsVerified",
  yandexVerification: "yandexVerification",
  metaDomainVerification: "metaDomainVerification",
  pinterestVerification: "pinterestVerification",
  noindex: "noindex",
  twitterHandle: "twitterHandle",
  /** Kardeş mağazalar: her satır "Ad | https://alanadi.com". */
  sisterSites: "sisterSites",
} as const;

export type SisterSite = { name: string; url: string };

/** social_json.sisterSites metnini ayrıştırır; geçersiz satırları ve kendi alan adını atar. */
export function parseSisterSites(raw: string | null | undefined, ownHost?: string): SisterSite[] {
  const own = ownHost?.toLowerCase().replace(/^www\./, "");
  const out: SisterSite[] = [];
  for (const line of (raw ?? "").split(/\r?\n/)) {
    const [namePart, ...rest] = line.split("|");
    const name = namePart?.trim();
    const urlRaw = rest.join("|").trim();
    if (!name || !/^https?:\/\//i.test(urlRaw)) continue;
    try {
      const u = new URL(urlRaw);
      const host = u.hostname.toLowerCase().replace(/^www\./, "");
      if (own && host === own) continue;
      if (out.some((x) => new URL(x.url).hostname.replace(/^www\./, "") === host)) continue;
      out.push({ name: name.slice(0, 80), url: u.origin });
    } catch {
      /* geçersiz adres */
    }
  }
  return out;
}

/** tenant_settings.social_json içindeki satış anahtarları; anahtar yoksa site satışa açıktır. */
export const SALES_SOCIAL_KEYS = {
  closed: "salesClosed",
  message: "salesClosedMessage",
} as const;

export const DEFAULT_SALES_CLOSED_MESSAGE = "Şu an sipariş alınmamaktadır.";

export type SalesStatus = { open: boolean; message: string };

export function salesStatusFromSocial(social: Record<string, string> | null | undefined): SalesStatus {
  const closed = social?.[SALES_SOCIAL_KEYS.closed] === "1";
  const message = social?.[SALES_SOCIAL_KEYS.message]?.trim() || DEFAULT_SALES_CLOSED_MESSAGE;
  return { open: !closed, message };
}

export const DEFAULT_SEO_TITLE_TEMPLATE = "{page} | {siteName}";

export function applySeoTitleTemplate(template: string | null | undefined, page: string, siteName: string) {
  const t = template && template.includes("{page}") ? template : DEFAULT_SEO_TITLE_TEMPLATE;
  return t.replaceAll("{page}", page).replaceAll("{siteName}", siteName).trim();
}

export const XML_FIELD_KEYS = [
  "externalId",
  "sku",
  "name",
  "description",
  "manufacturer",
  "category",
  "price",
  "compareAtPrice",
  "stock",
  "barcode",
  "oem",
  "imageUrl",
  "vehicleBrand",
  "vehicleModel",
  "vehicleGeneration",
  "vehicleEngine",
] as const;
export type XmlFieldKey = (typeof XML_FIELD_KEYS)[number];

export type XmlFieldMapping = Partial<Record<XmlFieldKey, string>>;

export const LISTING_PAGE_SIZE = 24;
export const XML_BATCH_SIZE = 500;
export const TENANT_HOST_CACHE_TTL_SECONDS = 300;
/** IndexNow sahiplik anahtarı; her sitede /indexnow-key.txt adresinden yayınlanır. */
export const INDEXNOW_KEY = "006d2fa8ce30d901faa7ab569601e3de";
export const TENANT_CONFIG_CACHE_TTL_SECONDS = 300;
export const NAV_CACHE_TTL_SECONDS = 600;
export * from "./seo-map";

/** Bu tutar ve üzeri siparişlerde kargo ücretsizdir (gönderici öder); altında alıcı ödemeli gönderilir. */
export const FREE_SHIPPING_THRESHOLD = 30_000;
/** Kampanyanın başladığı an; önceki siparişler alıcı ödemeliydi. */
export const FREE_SHIPPING_SINCE = new Date("2026-12-30T00:00:00+03:00");
export const FREE_SHIPPING_NOTE = "30.000 TL üzeri alışverişlerde ücretsiz kargo";

export function isFreeShipping(orderAmount: number): boolean {
  return orderAmount >= FREE_SHIPPING_THRESHOLD;
}

export function shippingPayerLabel(orderAmount: number): string {
  return isFreeShipping(orderAmount) ? "Ücretsiz" : "Alıcıya aittir";
}
