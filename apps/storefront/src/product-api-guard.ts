import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Harici sistemler (ör. Sales On) için salt okunur ürün arama ucunun koruması.
 *
 * - PRODUCT_API_KEYS: virgülle ayrılmış SHA-256 özetleri (anahtarın kendisi değil). Boşsa uç kapalıdır (404).
 *   Yenileme: yeni özeti listeye ekle, entegrasyon yeni anahtara geçince eskisini sil.
 * - PRODUCT_API_ALLOWED_IPS: virgülle ayrılmış IP listesi. Doluysa yalnızca bu adresler kullanabilir.
 * - PRODUCT_API_RATE_PER_MIN: anahtar başına dakikalık istek sınırı (varsayılan 60; süreç başına sayılır).
 * Anahtar üretmek için: node scripts/gen-product-api-key.mjs
 */

const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();
const failures = new Map<string, number[]>();

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function list(name: string): string[] {
  return (process.env[name] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ||
    headers.get("x-real-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    ""
  );
}

function matchesKey(token: string, hashes: string[]): boolean {
  const given = Buffer.from(hashKey(token));
  let ok = false;
  for (const h of hashes) {
    const expected = Buffer.from(h.toLowerCase());
    if (expected.length === given.length && timingSafeEqual(given, expected)) ok = true;
  }
  return ok;
}

/** Pencere içindeki istek sayısını artırır; sınır aşıldıysa true. */
function overLimit(store: Map<string, number[]>, id: string, max: number, now: number): boolean {
  const recent = (store.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  store.set(id, recent);
  if (store.size > 5000) for (const [k, v] of store) if (!v.some((t) => now - t < WINDOW_MS)) store.delete(k);
  return recent.length > max;
}

export type GuardResult = { ok: true } | { ok: false; status: number; error: string; retryAfter?: number };

export function guardProductApi(headers: Headers, now = Date.now()): GuardResult {
  const hashes = list("PRODUCT_API_KEYS");
  if (hashes.length === 0) return { ok: false, status: 404, error: "not_found" };

  const ip = clientIp(headers) || "unknown";
  const allowed = list("PRODUCT_API_ALLOWED_IPS");
  if (allowed.length > 0 && !allowed.includes(ip)) return { ok: false, status: 403, error: "forbidden" };

  // Yanlış anahtar denemeleri IP başına sınırlanır (kaba kuvveti yavaşlatır).
  if ((failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS).length >= 10) {
    return { ok: false, status: 429, error: "too_many_requests", retryAfter: 60 };
  }

  const auth = headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : (headers.get("x-api-key") ?? "").trim();
  if (!token || !matchesKey(token, hashes)) {
    overLimit(failures, ip, 10, now);
    return { ok: false, status: 401, error: "unauthorized" };
  }

  const max = Math.max(1, Number(process.env.PRODUCT_API_RATE_PER_MIN) || 60);
  if (overLimit(hits, hashKey(token), max, now)) {
    return { ok: false, status: 429, error: "too_many_requests", retryAfter: 60 };
  }
  return { ok: true };
}
