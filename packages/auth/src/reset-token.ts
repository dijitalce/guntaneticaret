import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Şifre sıfırlama bağlantısı için veritabanında tablo gerektirmeyen imzalı anahtar.
 * İmzaya mevcut şifre özeti de girer: şifre değişince eski bağlantılar kendiliğinden geçersiz olur (tek kullanımlık).
 */
export const RESET_TTL_MS = 60 * 60_000;

function secret(): string {
  return process.env.APP_SECRET || process.env.AUTH_SECRET || process.env.SESSION_SECRET || process.env.DATABASE_URL || "guntan";
}

function sign(customerId: string, expires: number, passwordHash: string): string {
  return createHmac("sha256", secret()).update(`reset|${customerId}|${expires}|${passwordHash}`).digest("base64url");
}

export function createResetToken(customerId: string, passwordHash: string, now = Date.now()): string {
  const expires = now + RESET_TTL_MS;
  return `${customerId}.${expires}.${sign(customerId, expires, passwordHash)}`;
}

export function resetTokenCustomerId(token: string): string | null {
  return token.split(".")[0] || null;
}

export function verifyResetToken(token: string, passwordHash: string, now = Date.now()): boolean {
  const [customerId, expiresRaw, signature, ...rest] = token.split(".");
  const expires = Number(expiresRaw);
  if (!customerId || !signature || rest.length || !Number.isFinite(expires) || expires < now) return false;
  const expected = Buffer.from(sign(customerId, expires, passwordHash));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
