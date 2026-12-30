"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { whatsappHref } from "./assurance";
import { IconWhatsapp } from "./icons";

const DISMISS_KEY = "wa-teaser-closed";

function remember() {
  try {
    sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {}
}

function wasClosed() {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** Sağ alttaki WhatsApp penceresi: araç ve parça bilgisini hazır mesaja çevirir. */
export function WhatsappWidget({ whatsapp, name, avatarUrl }: { whatsapp: string; name: string; avatarUrl: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState<"hidden" | "typing" | "message">("hidden");
  const [seen, setSeen] = useState(false);
  const [time, setTime] = useState("");
  const [vin, setVin] = useState("");
  const [car, setCar] = useState("");
  const [part, setPart] = useState("");
  const [product, setProduct] = useState("");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const checkout = path.startsWith("/odeme");

  useEffect(() => {
    if (checkout || wasClosed()) return;
    const typing = setTimeout(() => setTeaser("typing"), 3000);
    const message = setTimeout(() => setTeaser("message"), 4600);
    return () => {
      clearTimeout(typing);
      clearTimeout(message);
    };
  }, [checkout]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => setOpen(false), [path]);

  function show() {
    setOpen(true);
    setSeen(true);
    setTeaser("hidden");
    remember();
    setTime(new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }));
    setProduct(path.startsWith("/urun/") ? (document.querySelector("main h1")?.textContent?.trim() ?? "") : "");
  }

  function message() {
    const lines = ["Merhaba, parça için yardım almak istiyorum."];
    if (product) lines.push(`Ürün: ${product}`, `${window.location.origin}${path}`);
    lines.push(`Şase no: ${vin.trim()}`, `Araç (marka / model / yıl): ${car.trim()}`, `Aranan parça: ${part.trim()}`);
    return lines.join("\n");
  }

  function send(e: FormEvent) {
    e.preventDefault();
    window.open(whatsappHref(whatsapp, message()), "_blank", "noopener");
  }

  return (
    <div className={`wa-widget${open ? " is-open" : ""}`}>
      {open ? (
        <div className="wa-panel" role="dialog" aria-label={`${name} WhatsApp destek`}>
          <div className="wa-head">
            <span className="wa-avatar">
              <img src={avatarUrl} alt="" width={44} height={44} />
              <i />
            </span>
            <span className="wa-head-text">
              <strong>{name}</strong>
              <small>Parça desteği · WhatsApp</small>
            </span>
            <button type="button" className="wa-head-close" onClick={() => setOpen(false)} aria-label="Kapat">
              ×
            </button>
          </div>
          <div className="wa-chat">
            <span className="wa-day">BUGÜN</span>
            <p className="wa-bubble">
              Merhaba 👋 <time>{time}</time>
            </p>
            <p className="wa-bubble">
              Doğru parçayı bulmak için şase numaranızı ve aradığınız parçayı yazar mısınız? <time>{time}</time>
            </p>
          </div>
          <form className="wa-form" onSubmit={send}>
            <label>
              Şase no
              <input
                value={vin}
                onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                maxLength={17}
                placeholder="Ruhsattaki 17 haneli numara"
                autoComplete="off"
                autoCapitalize="characters"
              />
            </label>
            <label>
              Araç
              <input value={car} onChange={(e) => setCar(e.target.value)} maxLength={80} placeholder="Marka, model, yıl" />
            </label>
            <label>
              Aradığınız parça
              <input
                value={part}
                onChange={(e) => setPart(e.target.value)}
                maxLength={200}
                required={!product}
                placeholder={product ? "Sorunuz (isteğe bağlı)" : "Örn. ön fren balatası"}
              />
            </label>
            <button type="submit" className="wa-send">
              <IconWhatsapp />
              WhatsApp&apos;tan gönder
            </button>
            <small>Şase numarası yoksa boş bırakabilirsiniz.</small>
          </form>
        </div>
      ) : null}
      {!open && !checkout && teaser !== "hidden" ? (
        <div className="wa-teaser">
          <button
            type="button"
            className="wa-teaser-close"
            aria-label="Mesajı kapat"
            onClick={() => {
              setTeaser("hidden");
              remember();
            }}
          >
            ×
          </button>
          {teaser === "typing" ? (
            <span className="wa-typing" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <button type="button" className="wa-teaser-text" onClick={show}>
              Merhaba 👋 Şase numaranızla doğru parçayı bulalım mı?
            </button>
          )}
        </div>
      ) : null}
      <button
        ref={toggleRef}
        type="button"
        className="wa-toggle"
        aria-expanded={open}
        aria-label={open ? "WhatsApp penceresini kapat" : "WhatsApp destek"}
        onClick={() => (open ? setOpen(false) : show())}
      >
        {open ? (
          <span className="wa-x" aria-hidden="true">×</span>
        ) : (
          <>
            <IconWhatsapp />
            {seen || teaser === "hidden" ? null : <b className="wa-badge">1</b>}
          </>
        )}
      </button>
    </div>
  );
}
