import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Şifremi unuttum", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="account-auth-page">
      <nav className="breadcrumb">
        <Link href="/">Ana Sayfa</Link> › <Link href="/hesabim">Hesabım</Link> › Şifremi unuttum
      </nav>
      {sp.ok && (
        <p className="account-alert is-ok" role="status">
          Bu e-posta ile bir hesap varsa şifre sıfırlama bağlantısı gönderdik. Gelen kutunuzu ve spam klasörünü kontrol edin.
        </p>
      )}
      <div className="account-auth-card">
        <form action="/api/auth/forgot" method="post" className="account-auth-form">
          <h2>Şifremi unuttum</h2>
          <p className="account-auth-hint muted">Kayıtlı e-posta adresinizi yazın, yeni şifre bağlantısı gönderelim.</p>
          <label>
            E-posta
            <input className="input" name="email" type="email" autoComplete="email" required />
          </label>
          <button className="btn btn-primary" type="submit">
            Bağlantı gönder
          </button>
          <p className="account-auth-switch muted">
            <Link href="/hesabim">Girişe dön</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
