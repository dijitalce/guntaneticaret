import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { publicRedirect } from "@guntan/config";
import { requestPasswordReset } from "@guntan/auth";
import { getTenantContext, sendTemplate } from "@guntan/db";
import { resolveTenantByHost } from "@guntan/tenant";

/** Aynı adrese posta yağdırılmasın: e-posta başına 2 dakikada bir, toplamda saatte 100 istek. */
const lastSent = new Map<string, number>();
let hourStart = 0;
let hourCount = 0;

function allowed(email: string) {
  const now = Date.now();
  if (now - hourStart > 3_600_000) {
    hourStart = now;
    hourCount = 0;
    lastSent.clear();
  }
  if (hourCount >= 100 || now - (lastSent.get(email) ?? 0) < 120_000) return false;
  hourCount += 1;
  lastSent.set(email, now);
  return true;
}

async function send(email: string, host: string) {
  const reset = await requestPasswordReset(email);
  if (!reset) return;
  const tenant = await resolveTenantByHost(host);
  // Bağlantı adresi istek başlığından değil, kayıtlı alan adından kurulur.
  const { url } = await getTenantContext(tenant?.tenant.id);
  const result = await sendTemplate({
    key: "customer_password_reset",
    tenantId: tenant?.tenant.id ?? null,
    email: reset.user.email,
    vars: { customer_name: reset.user.firstName, reset_url: `${url}/api/auth/reset?token=${encodeURIComponent(reset.token)}` },
    relatedType: "customer",
    relatedId: reset.user.id,
    force: { email: true, sms: false },
  });
  if (!result.email?.ok) console.warn("[şifre sıfırlama] e-posta gönderilemedi:", result.email?.error);
}

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const h = await headers();
  // Yanıt hesabın var olup olmadığını (süreyle de) belli etmesin: gönderim arka planda.
  if (email && allowed(email)) {
    void send(email, h.get("x-request-host") ?? h.get("host") ?? "").catch((err) => console.error("[şifre sıfırlama]", err));
  }
  return NextResponse.redirect(publicRedirect("/sifremi-unuttum?ok=1", request), 303);
}
