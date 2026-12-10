/**
 * Pahalı filtre/arama adresleri için basit tarayıcı kontrolü.
 * Dağıtık scraper (istek başına ayrı IP) IP sınırıyla durmuyor; bu adresler her seferinde farklı olduğu için
 * önbellekten de dönmüyor. Çerezi olmayan istek MariaDB'ye hiç uğramaz: küçük bir sayfa çerezi
 * JavaScript ile yazıp yeniler. Ziyaretçiler çerezi zaten ilk sayfada alır (layout.tsx).
 * Kapatmak için: BOT_CHALLENGE=0
 */
export const GATE_COOKIE = "gk=1";

const FILTER_PARAMS = ["brand", "mfr", "model", "sort"];

/** Reklam/kampanya tıklaması: açılış sayfası asla kontrole takılmasın. */
const AD_PARAMS = ["gclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid", "utm_source"];

/**
 * Reklam denetimi, arama motoru ve kullanıcının isteğiyle sayfa açan yapay zekâ araçları.
 * Ad taklit edilebilir; asıl scraper tarayıcı gibi davrandığı için bu liste onu kapsamıyor.
 */
const ALLOWED_AGENTS =
  /AdsBot-Google|Mediapartners-Google|Googlebot|bingbot|adidxbot|facebookexternalhit|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|Claude-User|Claude-SearchBot|Applebot/i;

export function isExpensiveUrl(url) {
  let parsed;
  try {
    parsed = new URL(url, "http://x");
  } catch {
    return false;
  }
  const { pathname, searchParams } = parsed;
  if (pathname.startsWith("/api/") || pathname.startsWith("/yonetim") || pathname.startsWith("/_next/")) return false;
  if (pathname === "/arama") return searchParams.has("q");
  return FILTER_PARAMS.some((p) => searchParams.has(p));
}

export function needsChallenge(method, url, cookieHeader, userAgent) {
  if (method !== "GET" && method !== "HEAD") return false;
  if (!isExpensiveUrl(url)) return false;
  if (ALLOWED_AGENTS.test(String(userAgent ?? ""))) return false;
  const params = new URL(url, "http://x").searchParams;
  if (AD_PARAMS.some((p) => params.has(p))) return false;
  return !String(cookieHeader ?? "").split(";").some((c) => c.trim() === GATE_COOKIE);
}

const CHALLENGE_HTML = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Kontrol ediliyor…</title>
<body style="font-family:system-ui;padding:2rem"><p id="m">Sayfa açılıyor…</p>
<script>document.cookie="${GATE_COOKIE}; path=/; max-age=2592000; SameSite=Lax";
if(document.cookie.indexOf("${GATE_COOKIE}")>-1)location.reload();else document.getElementById("m").textContent="Devam etmek için tarayıcınızda çerezlere izin verin."</script>
<noscript>Devam etmek için JavaScript'i açın.</noscript></body></html>`;

/** 429: paylaşımlı önbellek bu yanıtı saklamaz (hostinger-start yalnızca <400 yanıtları önbelleğe açar). */
export function sendChallenge(res) {
  res.statusCode = 429;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("cdn-cache-control", "no-store");
  res.setHeader("x-guntan-app", "challenge");
  res.end(CHALLENGE_HTML);
}
