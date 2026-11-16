"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Camera, Filter, KeyRound, X } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Brands (order and logo files as in public/logos)                    */
/* ------------------------------------------------------------------ */

const BRANDS = [
  { name: "BMW", logo: "/logos/bmw.png" },
  { name: "Citroen", logo: "/logos/citroen1.png", alias: ["Citroën"] },
  { name: "Volkswagen", logo: "/logos/vw2.png", alias: ["VW"] },
  { name: "Fiat", logo: "/logos/fiattest.png" },
  { name: "Ford", logo: "/logos/ford.png" },
  { name: "Opel", logo: "/logos/opel44.png" },
  { name: "Dacia", logo: "/logos/Dacia1.png" },
  { name: "Honda", logo: "/logos/honda1.png" },
  { name: "Mercedes", logo: "/logos/Mercedes2.png", alias: ["Mercedes-Benz"] },
  { name: "Suzuki", logo: "/logos/suzuki.jpg" },
  { name: "Renault", logo: "/logos/Renault.png" },
  { name: "Skoda", logo: "/logos/skodaa.png", alias: ["Škoda"] },
  { name: "Hyundai", logo: "/logos/hyundia.png" },
  { name: "Peugeot", logo: "/logos/peugeot1.png" },
  { name: "Mazda", logo: "/logos/mazdaa.png" },
  { name: "Nissan", logo: "/logos/nissan.png" },
  { name: "Seat", logo: "/logos/seat1.png" },
  { name: "Kia", logo: "/logos/kia1.png" },
  { name: "Toyota", logo: "/logos/Toyota1.png" },
  { name: "Mini", logo: "/logos/minicooper1.png", alias: ["MiniCooper"] },
  { name: "Audi", logo: "/logos/audi1.png" },
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// whole words only, so "Mini" does not match "Dominik" and "Kia" not "Kiapa"
const BRAND_RX = Object.fromEntries(
  BRANDS.map((b) => [b.name, new RegExp(`(^|[^\\p{L}])(${[b.name, ...(b.alias || [])].map(esc).join("|")})(?=$|[^\\p{L}])`, "iu")]),
);
const matchesBrand = (car, brand) => BRAND_RX[brand]?.test(car.name || "") ?? false;

const FILTER_RESET_MS = 60_000;
const IDLE_MS = 10_000;

/* ------------------------------------------------------------------ */

export default function SchluesselBoard() {
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [brand, setBrand] = useState("");
  const [soldOnly, setSoldOnly] = useState(false);
  const [pickedId, setPickedId] = useState("");
  const [idle, setIdle] = useState(false);
  const [dark, setDark] = useState(false);

  const tableRef = useRef(null);
  const previewRef = useRef(null);

  /* data */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/schluessel", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) throw new Error();
        setCars(data.cars || []);
      } catch {
        if (alive) setError("Fehler beim Laden der Schlüssel- und Fahrzeugliste");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* light / dark: saved choice first, otherwise the device setting */
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      let saved = "";
      try {
        saved = localStorage.getItem("ac-theme") || "";
      } catch {
        /* ignore */
      }
      setDark(saved === "dark" || (saved !== "light" && mq.matches));
    };
    const t = setTimeout(apply, 0);
    mq.addEventListener("change", apply);
    return () => {
      clearTimeout(t);
      mq.removeEventListener("change", apply);
    };
  }, []);

  /* filters switch off 60 s after they were set */
  useEffect(() => {
    if (!brand) return;
    const t = setTimeout(() => setBrand(""), FILTER_RESET_MS);
    return () => clearTimeout(t);
  }, [brand]);
  useEffect(() => {
    if (!soldOnly) return;
    const t = setTimeout(() => setSoldOnly(false), FILTER_RESET_MS);
    return () => clearTimeout(t);
  }, [soldOnly]);

  /* waiting screen after 10 s without any input */
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), IDLE_MS);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    const events = ["pointerdown", "pointermove", "touchstart", "keydown", "wheel", "scroll"];
    events.forEach((e) => window.addEventListener(e, wake, { passive: true, capture: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, wake, { capture: true }));
    };
  }, []);

  /* list */
  const list = useMemo(() => {
    const rows = cars.filter((c) => (!brand || matchesBrand(c, brand)) && (!soldOnly || c.sold));
    return rows.sort((a, b) => a.name.localeCompare(b.name, "de"));
  }, [cars, brand, soldOnly]);

  // first car is selected whenever nothing (still visible) is selected
  const selected = list.find((c) => c._id === pickedId) || list[0] || null;

  const pickBrand = useCallback((name) => {
    setBrand((cur) => (cur === name ? "" : name));
    setTimeout(() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }, []);

  function pickCar(id) {
    setPickedId(id);
    setTimeout(() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
  }

  const filtered = Boolean(brand || soldOnly);

  return (
    <div className={`kp ${dark ? "kp-dark" : ""}`}>
      <div className="kp-wrap">
        {/* 1 · Brand logos */}
        <section className="kp-brands" aria-label="Marken">
          {BRANDS.map((b) => {
            const on = brand === b.name;
            return (
              <button key={b.name} type="button" onClick={() => pickBrand(b.name)} className={`kp-brand ${on ? "kp-brand-on" : ""}`} aria-pressed={on}>
                <span className="kp-logo">
                  <Image src={b.logo} alt={b.name} fill sizes="(min-width: 1536px) 160px, (min-width: 768px) 120px, 80px" className="object-contain" />
                </span>
                <span className="kp-brand-name">{b.name}</span>
              </button>
            );
          })}
        </section>

        {/* 2 · Table + preview */}
        <div ref={tableRef} className="kp-main">
          <section className="kp-card kp-table-card">
            {error ? <p className="kp-error">{error}</p> : null}
            <table className="kp-table">
              <thead>
                <tr>
                  <th>
                    <span className="inline-flex items-center gap-[0.4em]">
                      Fahrzeug
                      {brand ? (
                        <button type="button" onClick={() => setBrand("")} className="kp-x" title="Markenfilter zurücksetzen" aria-label="Markenfilter zurücksetzen">
                          <X className="h-[0.9em] w-[0.9em]" />
                        </button>
                      ) : null}
                    </span>
                  </th>
                  <th className="kp-c">Schl.Nr.</th>
                  <th className="kp-c">Anzahl</th>
                  <th className="kp-c kp-hide-sm">
                    <button
                      type="button"
                      onClick={() => setSoldOnly((v) => !v)}
                      className={`kp-th-btn ${soldOnly ? "kp-th-on" : ""}`}
                      title="Klicken, um nur verkaufte Fahrzeuge anzuzeigen"
                    >
                      Status
                      {soldOnly ? <Filter className="h-[0.85em] w-[0.85em]" /> : null}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 8 }, (_, i) => (
                      <tr key={i} className="kp-skel">
                        <td>
                          <span style={{ width: `${55 + ((i * 17) % 35)}%` }} />
                        </td>
                        <td className="kp-c">
                          <span style={{ width: "2.2em" }} />
                        </td>
                        <td className="kp-c">
                          <span style={{ width: "1.4em" }} />
                        </td>
                        <td className="kp-c kp-hide-sm">
                          <span style={{ width: "5em" }} />
                        </td>
                      </tr>
                    ))
                  : list.map((c) => {
                      const on = selected?._id === c._id;
                      return (
                        <tr key={c._id} onClick={() => pickCar(c._id)} className={on ? "kp-row-on" : ""} aria-selected={on}>
                          <td>
                            <span className={`kp-name ${c.sold ? "kp-name-sold" : ""}`}>{c.name || "Unbekanntes Fahrzeug"}</span>
                            {c.keyNote ? <span className="kp-note">{c.keyNote}</span> : null}
                          </td>
                          <td className="kp-c kp-num">{c.keyNumber || "–"}</td>
                          <td className="kp-c">{c.keyCount}</td>
                          <td className="kp-c kp-hide-sm">
                            <span className={`kp-badge ${c.sold ? "kp-badge-sold" : "kp-badge-ok"}`}>{c.sold ? "Verkauft" : "Verfügbar"}</span>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
            {!loading && !list.length ? (
              <div className="kp-empty">
                <KeyRound className="h-[1.8em] w-[1.8em]" />
                <p className="kp-empty-title">Keine Fahrzeuge gefunden</p>
                <p>{filtered ? "Passen Sie Ihre Filterkriterien an." : "Es sind noch keine Schlüssel-Daten hinterlegt."}</p>
              </div>
            ) : null}
          </section>

          <aside ref={previewRef} className="kp-card kp-preview">
            <div className="kp-preview-head">
              <Camera className="h-[1em] w-[1em]" /> Fahrzeugvorschau
            </div>
            <div className="kp-photo">
              {selected?.image ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selected.image} alt={selected.name} className="absolute inset-0 h-full w-full object-cover" />
                  <div className="kp-photo-cap">
                    <p className="kp-photo-title">{selected.adTitle || selected.name}</p>
                    {selected.keyNote ? <p className="kp-photo-note">{selected.keyNote}</p> : null}
                  </div>
                </>
              ) : (
                <div className="kp-nophoto">
                  <Camera className="h-[2.2em] w-[2.2em]" />
                  {selected ? (
                    <>
                      <p className="kp-nophoto-name">{selected.name}</p>
                      <p className="kp-nophoto-title">Kein Bild verfügbar</p>
                      <p>Für dieses Fahrzeug ist aktuell kein Bild in der Datenbank hinterlegt.</p>
                      {selected.keyNote ? <p className="kp-nophoto-note">Notiz: {selected.keyNote}</p> : null}
                    </>
                  ) : (
                    <>
                      <p className="kp-nophoto-title">Noch kein Fahrzeug ausgewählt</p>
                      <p>Wählen Sie links in der Tabelle ein Fahrzeug aus, um Details zu sehen.</p>
                    </>
                  )}
                </div>
              )}
              {selected?.sold ? <span className="kp-ribbon">VERKAUFT</span> : null}
            </div>
            <div className="kp-facts">
              <div className="kp-fact">
                <span>Schlüssel:</span>
                <strong className="kp-fact-key">{selected?.keyNumber || "–"}</strong>
              </div>
              <div className="kp-fact">
                <span>FIN:</span>
                <strong className="kp-fact-vin">{selected?.vin || "–"}</strong>
              </div>
            </div>
          </aside>
        </div>

        {/* 3 · Footer */}
        <footer className="kp-foot">
          <Link href="/dashboard" className="kp-back">
            <ArrowLeft className="h-[1em] w-[1em]" /> Dashboard
          </Link>
          <span>Automatische Filterrücksetzung nach 60 Sekunden Inaktivität.</span>
        </footer>
      </div>

      {idle ? <IdleScreen /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Waiting screen                                                      */
/* ------------------------------------------------------------------ */

function Letters({ text, delay = 0, step = 0.075, className }) {
  return (
    <span className={className} aria-label={text}>
      {Array.from(text).map((ch, i) => (
        <span key={i} className="kp-letter" style={{ animationDelay: `${delay + i * step}s` }} aria-hidden>
          {ch === " " ? "\u00a0" : ch}
        </span>
      ))}
    </span>
  );
}

function IdleScreen() {
  return (
    <div className="kp-idle" role="presentation">
      <span className="kp-glow kp-glow-a" />
      <span className="kp-glow kp-glow-b" />
      <span className="kp-glow kp-glow-c" />
      <div className="kp-idle-inner">
        <span className="kp-idle-logo">
          <Image src="/logo-autocenter.png" alt="Autocenter Jülich" width={1400} height={304} priority sizes="320px" className="h-auto w-full" />
        </span>
        <h1 className="kp-idle-name">
          <Letters text="AUTOCENTER" delay={0.4} step={0.07} className="kp-idle-l1" />
          <span className="kp-idle-rule" aria-hidden />
          <Letters text="Jülich" delay={1.35} step={0.11} className="kp-idle-l2" />
        </h1>
      </div>
    </div>
  );
}
