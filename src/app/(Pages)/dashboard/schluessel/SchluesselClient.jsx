"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarPlus, KeyRound, Loader2, Search, X } from "lucide-react";
import { ErrorNote, api, cx } from "@/app/(components)/sales/ui";
import { brandFromTitle } from "@/lib/listingParser";
import { dateDE, phaseLabel } from "@/lib/sales";

const PHASE_LAMP = { werkstatt: "#7b8592", aufbereitung: "#2b8fd6", platz: "#2fa36b", tuev: "#d99a1e", verkauft: "#c0392b" };
const ALIASES = { VW: "Volkswagen", Mercedes: "Mercedes-Benz", Citroen: "Citroën", Škoda: "Skoda" };
const OTHER = "Sonstige";

function brandOf(name) {
  const b = brandFromTitle(name) || "";
  if (b) return ALIASES[b] || b;
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  return first.length > 1 && /^[a-zäöüé-]+$/i.test(first) ? first[0].toUpperCase() + first.slice(1) : OTHER;
}

/** Monogram for the emblem: "Alfa Romeo" → AR, "BMW" → BMW, "Audi" → AU */
function monogram(brand) {
  if (brand === OTHER) return "•••";
  if (brand === "Volkswagen") return "VW";
  const parts = brand.split(/[\s-]+/).filter(Boolean);
  if (parts.length > 1) return parts.map((p) => p[0]).join("").slice(0, 3).toUpperCase();
  return brand.length <= 3 ? brand.toUpperCase() : brand.slice(0, 2).toUpperCase();
}

const keyNum = (k) => {
  const n = Number.parseInt(String(k || "").replace(/\D+/g, ""), 10);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
};
const byKey = (a, b) => keyNum(a.keyNumber) - keyNum(b.keyNumber) || String(a.keyNumber).localeCompare(String(b.keyNumber), "de") || a.name.localeCompare(b.name, "de");

export default function SchluesselClient() {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [brand, setBrand] = useState("");
  const [q, setQ] = useState("");
  const [showSold, setShowSold] = useState(false);
  const panel = useRef(null);

  // bring the keys of the chosen brand into view (long brand walls, phones)
  useEffect(() => {
    if (!brand) return;
    const t = setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    return () => clearTimeout(t);
  }, [brand]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await api("/api/fahrzeugakten");
      if (!alive) return;
      setLoading(false);
      if (!res.ok) return setError(res.data.error || "Fahrzeuge konnten nicht geladen werden.");
      setVehicles((res.data.vehicles || []).map((v) => ({ ...v, brand: brandOf(v.name) })));
    })();
    return () => {
      alive = false;
    };
  }, []);

  const pool = useMemo(() => vehicles.filter((v) => showSold || v.phase !== "verkauft"), [vehicles, showSold]);

  const brands = useMemo(() => {
    const map = new Map();
    for (const v of pool) {
      const e = map.get(v.brand) || { name: v.brand, cars: 0, keys: 0, missing: 0 };
      e.cars += 1;
      e.keys += Number(v.keyCount || 0);
      if (!v.keyNumber) e.missing += 1;
      map.set(v.brand, e);
    }
    return [...map.values()].sort((a, b) => (a.name === OTHER) - (b.name === OTHER) || b.cars - a.cars || a.name.localeCompare(b.name, "de"));
  }, [pool]);

  const term = q.trim().toLowerCase();
  const list = useMemo(() => {
    const rows = term
      ? pool.filter((v) => [v.keyNumber, v.name, v.vin].some((x) => String(x || "").toLowerCase().includes(term)))
      : brand
        ? pool.filter((v) => v.brand === brand)
        : [];
    return [...rows].sort(byKey);
  }, [pool, brand, term]);

  const totals = useMemo(
    () => ({ cars: pool.length, keys: pool.reduce((s, v) => s + Number(v.keyCount || 0), 0), missing: pool.filter((v) => !v.keyNumber).length }),
    [pool],
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      {/* Title plate */}
      <div className="ind-plate flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h1 className="ind-title">Schlüsselbrett</h1>
          <p className="text-[12.5px] text-muted">Marke wählen – alle Schlüssel der Fahrzeuge dieser Marke auf einen Blick.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="kb-stat">
            <span>{totals.cars}</span>Fahrzeuge
          </div>
          <div className="kb-stat">
            <span>{totals.keys}</span>Schlüssel
          </div>
          {totals.missing ? (
            <div className="kb-stat kb-stat-warn" title="Fahrzeuge ohne Schlüssel-Nr.">
              <span>{totals.missing}</span>ohne Nr.
            </div>
          ) : null}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7480]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Schlüssel-Nr., Fahrzeug oder FIN …" className="field pl-8 pr-8" />
          {q ? (
            <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6b7480] hover:text-ink" aria-label="Suche leeren">
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[#3e454e]">
          <input type="checkbox" checked={showSold} onChange={(e) => setShowSold(e.target.checked)} className="h-4 w-4" />
          Verkaufte Fahrzeuge anzeigen
        </label>
      </div>

      {error ? <ErrorNote onClose={() => setError("")}>{error}</ErrorNote> : null}

      {/* Brand wall */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Fahrzeuge werden geladen …
        </div>
      ) : brands.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {brands.map((b) => {
            const on = !term && brand === b.name;
            return (
              <button key={b.name} type="button" onClick={() => {
                  setQ("");
                  setBrand(on ? "" : b.name);
                }} className={cx("kb-tile group", on && "kb-tile-on")} aria-pressed={on}>
                <span className="kb-emblem">
                  <span className="kb-emblem-ring" />
                  <span className="kb-emblem-core">{monogram(b.name)}</span>
                </span>
                <span className="kb-brand">{b.name}</span>
                <span className="kb-meta">
                  {b.cars} {b.cars === 1 ? "Fahrzeug" : "Fahrzeuge"} · {b.keys} <KeyRound className="inline h-3 w-3 -translate-y-px" />
                </span>
                {b.missing ? <span className="kb-flag" title={`${b.missing} ohne Schlüssel-Nr.`}>{b.missing}</span> : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="card px-4 py-14 text-center text-[13px] text-muted">Keine Fahrzeuge vorhanden.</div>
      )}

      {/* Keys of the chosen brand (or search hits) */}
      {term || brand ? (
        <section ref={panel} className="ind-panel scroll-mt-4">
          <div className="ind-toolbar flex flex-wrap items-center gap-3 px-4 py-2.5">
            {term ? (
              <p className="text-[13px] font-semibold text-[#1f252c]">
                {list.length} Treffer für „{q.trim()}“
              </p>
            ) : (
              <>
                <span className="kb-emblem kb-emblem-sm">
                  <span className="kb-emblem-ring" />
                  <span className="kb-emblem-core">{monogram(brand)}</span>
                </span>
                <p className="text-[14px] font-semibold text-[#1f252c]">
                  {brand} <span className="font-normal text-[#5d6671]">· {list.length} Schlüssel-Plätze</span>
                </p>
              </>
            )}
            <button type="button" onClick={() => {
                setQ("");
                setBrand("");
              }} className="ind-icon-btn ml-auto" title="Schließen" aria-label="Schließen">
              <X className="h-4 w-4" />
            </button>
          </div>

          {list.length ? (
            <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((v) => (
                <Link key={v._id} href={`/dashboard/fahrzeugverwaltung?id=${v._id}`} className="kb-key group">
                  <span className={cx("kb-fob", !v.keyNumber && "kb-fob-empty")}>
                    <span className="kb-fob-hole" />
                    <span className="kb-fob-label">Nr.</span>
                    <span className="kb-fob-num">{v.keyNumber || "–"}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-1">
                      <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#1f252c]">{v.name || "Unbekanntes Fahrzeug"}</span>
                      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9aa2ac] transition group-hover:text-[#1f252c]" />
                    </span>
                    <span className="mt-1 block truncate font-mono text-[10.5px] tracking-[0.04em] text-[#5d6671]">{v.vin || "keine FIN"}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5d6671]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="ind-lamp" style={{ "--lamp": PHASE_LAMP[v.phase] || "#7b8592" }} />
                        {phaseLabel(v.phase)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <KeyRound className="h-3 w-3" />
                        {v.keyCount ?? 0} Stk.
                      </span>
                      {v.inStockSince ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarPlus className="h-3 w-3" />
                          {dateDE(v.inStockSince)}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="px-4 py-10 text-center text-[13px] text-muted">Kein Schlüssel gefunden.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
