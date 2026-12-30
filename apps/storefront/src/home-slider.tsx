"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

type Slide = {
  alt: string;
  href: string;
  image: string;
  /** Dar ekranda (640px altı) gösterilen dikey (4:5) görsel. */
  mobileImage?: string;
};

export function HomeSlider({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const go = useCallback((dir: number) => {
    setI((cur) => (cur + dir + slides.length) % slides.length);
  }, [slides.length]);

  const single = slides.length < 2;

  useEffect(() => {
    if (paused || single) return;
    const t = setInterval(() => go(1), 6500);
    return () => clearInterval(t);
  }, [go, paused, single]);

  const slide = slides[i]!;
  return (
    <section
      className={`home-slider${slide.mobileImage ? " has-mobile" : ""}`}
      aria-roledescription="carousel"
      aria-label="Kampanyalar"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Link className="home-slide" href={slide.href} key={slide.image}>
        {slide.mobileImage ? (
          // Ekran genişliğine göre iki ayrı tasarım; next/image tek kaynak verdiği için <picture>.
          <picture>
            <source media="(max-width: 640px)" srcSet={slide.mobileImage} width={1080} height={1350} />
            <img src={slide.image} alt={slide.alt} width={1920} height={820} fetchPriority={i === 0 ? "high" : "auto"} />
          </picture>
        ) : (
          <Image
            src={slide.image}
            alt={slide.alt}
            width={1400}
            height={599}
            sizes="(max-width: 1400px) 100vw, 1400px"
            // priority → Next otomatik preload ekler; unoptimized + srcset uyumsuzluğu
            // veya hızlı slide değişiminde "preloaded but not used" uyarısı verir.
            loading={i === 0 ? "eager" : "lazy"}
          />
        )}
      </Link>
      {single ? null : (
        <div className="home-slider-nav">
          <button type="button" className="home-slider-arrow" onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(-1); }} aria-label="Önceki slayt">‹</button>
          <div className="home-slider-dots">
            {slides.map((s, idx) => (
              <button
                key={s.image}
                type="button"
                className={idx === i ? "is-active" : undefined}
                aria-label={`Slayt ${idx + 1}`}
                aria-current={idx === i || undefined}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setI(idx); }}
              />
            ))}
          </div>
          <button type="button" className="home-slider-arrow" onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(1); }} aria-label="Sonraki slayt">›</button>
        </div>
      )}
    </section>
  );
}
