import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { isResetTokenValid } from "@guntan/auth";
import { COOKIE_PASSWORD_RESET } from "../../src/password-reset";

export const metadata: Metadata = { title: "Yeni şifre", robots: { index: false, follow: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ hata?: string }> }) {
  const sp = await searchParams;
  const token = (await cookies()).get(COOKIE_PASSWORD_RESET)?.value ?? "";
  const valid = token ? await isResetTokenValid(token) : false;
  return (
    <div className="account-auth-page">
      <nav className="breadcrumb">
        <Link href="/">Ana Sayfa</Link> › <Link href="/hesabim">Hesabım</Link> › Yeni şifre
      </nav>
      {sp.hata === "sifre" && (
        <p className="account-alert is-bad" role="alert">
          Şifre en az 6 karakter olmalı ve iki alan aynı olmalı.
        </p>
      )}
      <div className="account-auth-card">
        {valid ? (
          <form action="/api/auth/reset" method="post" className="account-auth-form">
            <h2>Yeni şifre belirle</h2>
            <label>
              Yeni şifre
              <input className="input" name="newPassword" type="password" autoComplete="new-password" required minLength={6} />
            </label>
            <label>
              Yeni şifre (tekrar)
              <input className="input" name="newPasswordConfirm" type="password" autoComplete="new-password" required minLength={6} />
            </label>
            <button className="btn btn-primary" type="submit">
              Şifreyi kaydet
            </button>
          </form>
        ) : (
          <div className="account-auth-form">
            <h2>Bağlantı geçersiz</h2>
            <p className="account-auth-hint muted">Bağlantının süresi dolmuş veya daha önce kullanılmış.</p>
            <Link className="btn btn-primary" href="/sifremi-unuttum">
              Yeni bağlantı iste
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
