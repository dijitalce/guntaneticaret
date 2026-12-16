import { SEO_SOCIAL_KEYS, SOCIAL_LINKS, parseSisterSites, applySeoTitleTemplate, type TenantPublicConfig } from "@guntan/types";

/** Sitenin başlık şablonunu ({page} | {siteName}) uygular. */
export function pageTitle(tenant: TenantPublicConfig, page: string) {
  return applySeoTitleTemplate(tenant.seoTitleTemplate, page, tenant.siteName);
}

export function sisterSitesOf(tenant: TenantPublicConfig) {
  return parseSisterSites(tenant.social?.[SEO_SOCIAL_KEYS.sisterSites], tenant.tenant.canonicalHost);
}

export function socialProfileUrls(tenant: TenantPublicConfig): string[] | undefined {
  const social = tenant.social ?? {};
  const urls = [
    ...SOCIAL_LINKS.map((s) => social[s.key]).filter((u): u is string => !!u && /^https?:\/\//i.test(u)),
    ...sisterSitesOf(tenant).map((x) => x.url),
  ];
  return urls.length ? urls : undefined;
}

export function tenantNoIndex(tenant: TenantPublicConfig) {
  return tenant.social?.[SEO_SOCIAL_KEYS.noindex] === "1";
}

export function tenantVerification(tenant: TenantPublicConfig) {
  const s = tenant.social ?? {};
  const google = s[SEO_SOCIAL_KEYS.googleVerification];
  const bing = s[SEO_SOCIAL_KEYS.bingVerification];
  const yandex = s[SEO_SOCIAL_KEYS.yandexVerification];
  const other: Record<string, string> = {};
  if (bing) other["msvalidate.01"] = bing;
  const metaDomain = s[SEO_SOCIAL_KEYS.metaDomainVerification];
  const pinterest = s[SEO_SOCIAL_KEYS.pinterestVerification];
  if (metaDomain) other["facebook-domain-verification"] = metaDomain;
  if (pinterest) other["p:domain_verify"] = pinterest;
  if (!google && !yandex && !Object.keys(other).length) return undefined;
  return {
    google: google || undefined,
    yandex: yandex || undefined,
    other: Object.keys(other).length ? other : undefined,
  };
}

/** Listeleme sayfaları: 2+ sayfa kendi adresini canonical gösterir, yoksa Google derin sayfalardaki ürünleri izlemez. */
export function pagination(sp: Record<string, string | undefined>, path: string) {
  const page = Math.max(1, Math.floor(Number(sp.page ?? 1)) || 1);
  return {
    page,
    path: page > 1 ? `${path}?page=${page}` : path,
    suffix: page > 1 ? ` – Sayfa ${page}` : "",
  };
}

export function absoluteUrl(host: string, path: string) {
  const base = host.startsWith("http") ? host : `https://${host}`;
  return `${base.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

const FALLBACK_SITE = "https://guntanotoyedekparca.com";

/** Next metadataBase: relative OG/Twitter görsellerini production origin ile çöz. */
export function metadataBaseForHost(host?: string | null): URL {
  const value = (host ?? "").trim();
  if (value.startsWith("http://") || value.startsWith("https://")) {
    try {
      const url = new URL(value);
      if (url.hostname && url.hostname !== "0.0.0.0") return url;
    } catch {
      /* fall through */
    }
  }

  const hostname = (value.split(":")[0] ?? "").toLowerCase();
  if (hostname && hostname !== "0.0.0.0" && hostname !== "127.0.0.1") {
    if (hostname === "localhost" || hostname.endsWith(".localhost")) {
      return new URL(`http://${hostname}${value.includes(":") ? `:${value.split(":")[1]}` : ":3000"}`);
    }
    return new URL(`https://${hostname}`);
  }

  const envUrl = process.env.STOREFRONT_URL ?? FALLBACK_SITE;
  try {
    const url = new URL(envUrl);
    if (url.hostname && url.hostname !== "0.0.0.0") return url;
  } catch {
    /* fall through */
  }
  return new URL(FALLBACK_SITE);
}

export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export function breadcrumbJsonLd(host: string, crumbs: { name: string; path?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      ...(c.path ? { item: absoluteUrl(host, c.path) } : {}),
    })),
  };
}

export function itemListJsonLd(
  host: string,
  name: string,
  items: { name: string; slug: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: absoluteUrl(host, `/urun/${item.slug}`),
      name: item.name,
    })),
  };
}

export function collectionPageJsonLd(host: string, name: string, description: string, path: string, siteName?: string) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url: absoluteUrl(host, path),
    isPartOf: {
      "@type": "WebSite",
      name: siteName ?? name,
      url: absoluteUrl(host, "/"),
    },
  };
}
