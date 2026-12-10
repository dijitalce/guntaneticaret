import Link from "next/link";
import { manufacturerLogoUrl } from "./manufacturer-logo";

type FacetItem = { id: string; name: string; slug: string; count: number; logo?: string | null };

export function CategoryFilters({
  manufacturers,
  brands,
  manufacturerSlug,
  brandSlug,
  href,
}: {
  manufacturers: FacetItem[];
  brands: FacetItem[];
  manufacturerSlug?: string;
  brandSlug?: string;
  href: (overrides?: Record<string, string | undefined>) => string;
}) {
  const hasActiveFilters = Boolean(manufacturerSlug);

  return (
    <div className="filter-panel">
      <div className="filter-panel-head">
        Filtreler
        {hasActiveFilters && (
          <Link className="filter-clear" href={href({ mfr: undefined, page: undefined })}>
            Temizle
          </Link>
        )}
      </div>

      {manufacturers.length > 0 && (
        <div className="filter-group">
          <div className="filter-group-title">Üretici</div>
          <Link
            rel="nofollow"
            className={`filter-link${!manufacturerSlug ? " is-active" : ""}`}
            href={href({ mfr: undefined, page: undefined })}
          >
            Tümü
          </Link>
          {manufacturers.map((m) => (
            <Link
            rel="nofollow"
              key={m.id}
              className={`filter-link${manufacturerSlug === m.slug ? " is-active" : ""}`}
              href={href({ mfr: m.slug, page: undefined })}
            >
              <span className="filter-mfr">
                {manufacturerLogoUrl(m.name, m.logo) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={manufacturerLogoUrl(m.name, m.logo)!} alt="" height={16} loading="lazy" />
                )}
                {m.name}
              </span>
              <em>{m.count}</em>
            </Link>
          ))}
        </div>
      )}

      {brands.length > 0 && (
        <div className="filter-group">
          <div className="filter-group-title">Araç markası</div>
          <Link
            rel="nofollow"
            className={`filter-link${!brandSlug ? " is-active" : ""}`}
            href={href({ brand: undefined, model: undefined, page: undefined })}
          >
            Tümü
          </Link>
          {brands.map((b) => (
            <Link
            rel="nofollow"
              key={b.id}
              className={`filter-link${brandSlug === b.slug ? " is-active" : ""}`}
              href={href({ brand: b.slug, model: undefined, page: undefined })}
            >
              <span>{b.name}</span>
              <em>{b.count}</em>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
