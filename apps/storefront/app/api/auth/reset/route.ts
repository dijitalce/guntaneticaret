import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { publicRedirect } from "@guntan/config";
import { resetCustomerPassword } from "@guntan/auth";
import { COOKIE_PASSWORD_RESET } from "../../../../src/password-reset";

/** E-postadaki bağlantı: anahtar çereze alınır ki adres çubuğunda ve analiz araçlarında kalmasın. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const res = NextResponse.redirect(publicRedirect("/sifre-sifirla", request), 303);
  res.cookies.set(COOKIE_PASSWORD_RESET, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function POST(request: Request) {
  const token = (await cookies()).get(COOKIE_PASSWORD_RESET)?.value ?? "";
  const form = await request.formData();
  const password = String(form.get("newPassword") ?? "");
  if (password.length < 6 || password !== String(form.get("newPasswordConfirm") ?? "")) {
    return NextResponse.redirect(publicRedirect("/sifre-sifirla?hata=sifre", request), 303);
  }
  const ok = await resetCustomerPassword(token, password);
  const res = NextResponse.redirect(publicRedirect(ok ? "/hesabim?sifre=1" : "/sifre-sifirla", request), 303);
  if (ok) res.cookies.delete(COOKIE_PASSWORD_RESET);
  return res;
}
