/** partial: sorgulardan en az biri süre sınırına takıldı, sonuç eksik olabilir. */
export type SearchAttempt<T> = { hits: T[]; partial: boolean };

/**
 * Süre dolup hiç sonuç çıkmadıysa bir kez daha dener: ilk deneme veritabanı sayfalarını belleğe aldığı için
 * ikincisi çoğunlukla yetişir. Eksik sonuç önbelleğe yazılmamalı (partial).
 */
export async function runSearchAttempts<T>(attempt: () => Promise<SearchAttempt<T>>): Promise<SearchAttempt<T>> {
  const first = await attempt();
  if (!first.partial || first.hits.length > 0) return first;
  return attempt();
}
