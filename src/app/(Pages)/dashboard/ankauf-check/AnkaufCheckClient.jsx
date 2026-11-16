"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  CarFront,
  CheckCircle2,
  ExternalLink,
  Gauge,
  HandCoins,
  Info,
  Link2,
  Loader2,
  Brain,
  ScanSearch,
  Trash2,
  XCircle,
} from "lucide-react";
import { ErrorNote, api, cx } from "@/app/(components)/sales/ui";
import { confirmDialog } from "@/app/(components)/ConfirmHost";
import { VERDICTS, calculate, vehicleAge } from "@/lib/dealCheck";
import { listingCardDetails } from "@/lib/listingParser";
import { dateDE } from "@/lib/sales";
import TravelTime, { useTravel } from "@/app/(components)/TravelTime";

const eur = (n) => (n == null || Number.isNaN(n) ? "–" : `${new Intl.NumberFormat("de-DE").format(Math.round(n))} €`);
const int = (n) => (n == null ? "–" : new Intl.NumberFormat("de-DE").format(Math.round(n)));

const STEPS = ["Inserat wird gelesen …", "Vergleichsangebote werden gesucht …", "Marktpreise werden ausgewertet …", "Risiken und Kalkulation …"];

const TONE = {
  good: { bar: "bg-emerald-600", text: "text-emerald-700", soft: "bg-emerald-50 ring-emerald-600/20", icon: CheckCircle2 },
  warn: { bar: "bg-amber-500", text: "text-amber-700", soft: "bg-amber-50 ring-amber-600/20", icon: HandCoins },
  bad: { bar: "bg-rose-600", text: "text-rose-700", soft: "bg-rose-50 ring-rose-600/20", icon: XCircle },
};

const CONF = { high: "Hohe Datenbasis", medium: "Mittlere Datenbasis", low: "Geringe Datenbasis" };

export default function AnkaufCheckClient() {
  const router = useRouter();
  const search = useSearchParams();
  const openId = search.get("id") || "";

  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [check, setCheck] = useState(null);
  const [history, setHistory] = useState([]);

  async function loadHistory() {
    const res = await api("/api/ankauf/check");
    if (res.ok) setHistory(res.data.checks || []);
  }

  useEffect(() => {
    const t = setTimeout(loadHistory, 0);
    return () => clearTimeout(t);
  }, []);

  // open a saved check from the list (?id=…)
  useEffect(() => {
    if (!openId || check?._id === openId) return;
    let alive = true;
    (async () => {
      const res = await api(`/api/ankauf/check/${openId}`);
      if (alive && res.ok) setCheck(res.data.check);
    })();
    return () => {
      alive = false;
    };
  }, [openId, check?._id]);

  // step text while the analysis runs
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 9000);
    return () => clearInterval(t);
  }, [busy]);

  async function analyse(e) {
    e?.preventDefault();
    if (!url.trim()) return setError("Bitte den Link zum Inserat einfügen.");
    setBusy(true);
    setStep(0);
    setError("");
    const res = await api("/api/ankauf/check", { method: "POST", body: { url: url.trim() } });
    setBusy(false);
    if (!res.ok) {
      return setError(res.data.error || "Analyse fehlgeschlagen.");
    }
    setCheck(res.data.check);
    if (res.data.warning) setError(res.data.warning);
    if (res.data.check?._id) router.replace(`/dashboard/ankauf-check?id=${res.data.check._id}`, { scroll: false });
    loadHistory();
  }

  async function remove(row) {
    if (!(await confirmDialog({ title: "Analyse löschen", message: `„${row.name || "Analyse"}“ aus dem Verlauf löschen?`, confirmLabel: "Löschen", danger: true }))) return;
    await api(`/api/ankauf/check/${row._id}`, { method: "DELETE" });
    if (check?._id === row._id) {
      setCheck(null);
      router.replace("/dashboard/ankauf-check", { scroll: false });
    }
    loadHistory();
  }

  // driving time for the driver's cost – saved with new checks, fetched for older ones
  const fetchedTravel = useTravel(check && !check.travel ? check.vehicle?.location : "").data;
  const calc = useMemo(
    () => (check ? calculate({ ...check, travel: check.travel || (fetchedTravel?.minutes ? fetchedTravel : null) }) : null),
    [check, fetchedTravel],
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <div className="ind-plate flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#a3aab3] bg-gradient-to-b from-[#f6f7f8] to-[#dde1e5] text-[#3e454e]">
          <ScanSearch className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h1 className="ind-title">Ankauf-Check</h1>
          <p className="text-[11.5px] text-[#5d6671]">Inserat prüfen: Marktwert, Risiken und Händler-Kalkulation – Kaufen, Verhandeln oder Finger weg.</p>
        </div>
        <Link href="/dashboard/ankauf-check/gehirn" className="btn btn-secondary btn-sm ml-auto">
          <Brain /> Gehirn
        </Link>
      </div>

      {/* Input */}
      <form onSubmit={analyse} className="card p-4">
        <label htmlFor="ac-url" className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          Link zum Inserat (mobile.de, AutoScout24, Kleinanzeigen)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="ac-url" className="field pl-8" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://suchen.mobile.de/fahrzeuge/details.html?id=…" disabled={busy} />
          </div>
          <button type="submit" className="btn btn-primary shrink-0" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <ScanSearch />} {busy ? "Analysiert …" : "Analysieren"}
          </button>
        </div>
        {busy ? (
          <div className="mt-3 flex items-center gap-2 rounded-md bg-[#f3f4f6] px-3 py-2 text-[12.5px] text-[#3e454e]">
            <Loader2 className="h-4 w-4 animate-spin" /> {STEPS[step]} <span className="text-muted">(dauert ca. 30–60 Sekunden)</span>
          </div>
        ) : null}
      </form>

      {error ? <ErrorNote onClose={() => setError("")}>{error}</ErrorNote> : null}

      {check && calc ? <Result check={check} calc={calc} onUpdate={(c) => { setCheck(c); loadHistory(); }} /> : null}

      {/* History */}
      <section className="card overflow-hidden">
        <div className="ind-toolbar flex items-center gap-2 px-4 py-2.5">
          <h2 className="text-[13px] font-semibold text-ink">Letzte Analysen</h2>
          <span className="ind-count tabular-nums">{history.length}</span>
        </div>
        {history.length ? (
          <ul className="divide-y divide-[#eceef1]">
            {history.map((h) => {
              const v = VERDICTS[h.verdict];
              const tone = TONE[v?.tone] || null;
              return (
                <li key={h._id} className={cx("flex items-center gap-3 px-4 py-2.5", check?._id === h._id && "bg-[#f3f4f6]")}>
                  <button type="button" onClick={() => router.replace(`/dashboard/ankauf-check?id=${h._id}`, { scroll: false })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[3px] bg-[#eceef1] text-[#a3aab3]">
                      {h.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={h.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <CarFront className="h-4 w-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">{h.name || "Fahrzeug"}</span>
                      <span className="block text-[11.5px] text-muted">
                        {h.source || "Inserat"} · {eur(h.adPrice)} · {dateDE(h.createdAt?.slice(0, 10))} {h.createdBy ? `· ${h.createdBy}` : ""}
                      </span>
                    </span>
                    {h.boughtPrice ? <span className="shrink-0 rounded-[3px] bg-[#3e454e] px-2 py-0.5 text-[11px] font-semibold text-white">Gekauft {eur(h.boughtPrice)}</span> : null}
                    {v ? <span className={cx("shrink-0 rounded-[3px] px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", tone?.soft, tone?.text)}>{v.label}</span> : null}
                  </button>
                  <button type="button" onClick={() => remove(h)} className="ind-act ind-act-danger shrink-0 rounded-[3px] border border-[#cfd4da]" title="Löschen" aria-label="Löschen">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-6 text-center text-[12.5px] text-muted">Noch keine Analysen.</p>
        )}
      </section>
    </div>
  );
}

/* ------------------------------ result ------------------------------ */

function Result({ check, onUpdate, calc }) {
  const { vehicle, market } = check;
  const details = listingCardDetails(vehicle, check.description, check.createdAt || undefined);
  const age = vehicleAge(vehicle.firstRegistration, check.createdAt ? new Date(check.createdAt) : undefined);
  const perYear = age > 0 && Number.isFinite(vehicle.mileage) && vehicle.mileage >= 0 ? vehicle.mileage / age : null;
  const condition = details.condition || (check.risks?.some((risk) => risk.quoteRequired) ? "Streifschaden laut Inserat" : "");
  const r = check.research || {};
  const v = VERDICTS[calc.verdict];
  const needsRepair = calc.repairs.length > 0;
  const tone = TONE[v?.tone] || TONE.warn;
  const Icon = tone.icon;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        {/* Verdict */}
        <section className="card relative overflow-hidden">
          <span className={cx("absolute inset-y-0 left-0 w-1.5", tone.bar)} />
          <div className="flex flex-wrap items-start gap-4 py-4 pl-6 pr-4">
            <Icon className={cx("mt-0.5 h-8 w-8 shrink-0", tone.text)} />
            <div className="min-w-0 flex-1">
              <p className={cx("text-[22px] font-bold leading-tight tracking-[0.01em]", tone.text)}>{v ? v.label : "Keine Bewertung möglich"}</p>
              <ul className="mt-1.5 space-y-1 text-[13px] text-body">
                {calc.reasons.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              {check.aiError && !market ? (
                <p className="mt-2 flex items-start gap-1.5 rounded-[3px] bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-900 ring-1 ring-inset ring-amber-600/20">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> KI-Recherche nicht verfügbar. {check.aiError}
                </p>
              ) : null}
            </div>
            {market ? (
              <span
                className={cx(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-[3px] px-2 py-1 text-[11px] font-semibold ring-1 ring-inset",
                  market.confidence === "high" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-amber-50 text-amber-800 ring-amber-600/20",
                )}
                title={`${market.count} Vergleichspreise, Streuung ${Math.round(market.spread * 100)} %`}
              >
                <Gauge className="h-3.5 w-3.5" /> {CONF[market.confidence]}
              </span>
            ) : null}
          </div>
          {calc.asking != null || calc.ok || needsRepair ? (
            <div className="grid grid-cols-2 border-t border-[#e3e6ea] sm:grid-cols-3">
              <Stat label="Angebotspreis" value={eur(calc.asking)} />
              {market ? <Stat label={market.proxy ? "Grobe Marktorientierung" : "Marktwert intakter Vergleichsfahrzeuge"} value={eur(market.value)} sub={`${eur(market.low)} – ${eur(market.high)}`} /> : null}
              {needsRepair ? <Stat label="Reparatur geschätzt" value={eur(calc.repairCosts.expected)} sub={`${eur(calc.repairCosts.low)} – ${eur(calc.repairCosts.high)}`} /> : null}
              {calc.ok ? (
                <>
                  <Stat label="Verkauf geschätzt" value={eur(calc.sale)} sub={calc.saleLow < calc.saleHigh ? `${eur(calc.saleLow)} – ${eur(calc.saleHigh)}` : undefined} />
                  {calc.profit != null ? <Stat label="Ergebnis beim Angebotspreis" value={eur(calc.profit)} sub={calc.profitLow < calc.profitHigh ? `${eur(calc.profitLow)} – ${eur(calc.profitHigh)}` : undefined} strong tone={calc.profit >= calc.minProfit ? "good" : calc.profit > 0 ? "warn" : "bad"} /> : null}
                  <Stat label="Rechnerische Gewinnschwelle" value={calc.breakEven > 0 ? eur(calc.breakEven) : "Kein Spielraum"} sub={calc.conservativeBreakEven < calc.breakEven ? `Vorsichtig: ${eur(calc.conservativeBreakEven)}` : undefined} />
                </>
              ) : null}
            </div>
          ) : null}
          {calc.ok ? <BuyLimit calc={calc} /> : null}
        </section>

        {/* How the brain decided */}
        {calc.ok ? (
          <section className="card overflow-hidden">
            <div className="ind-toolbar flex items-center gap-2 px-4 py-2.5">
              <Brain className="h-4 w-4 text-[#5a636e]" />
              <h2 className="text-[13px] font-semibold text-ink">So hat das Gehirn entschieden</h2>
              <Link href="/dashboard/ankauf-check/gehirn" className="link ml-auto text-[11.5px]">
                Wissen ansehen
              </Link>
            </div>
            <ul className="divide-y divide-[#eceef1]">
              {calc.factors.map((f, i) => (
                <li key={i} className="flex items-start gap-3 px-4 py-2 text-[12.5px]">
                  <span
                    className={cx(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[11px] font-bold leading-none text-white",
                      f.tone === "good" ? "bg-emerald-600" : f.tone === "bad" ? "bg-rose-600" : "bg-[#8a929c]",
                    )}
                  >
                    {f.tone === "good" ? "+" : f.tone === "bad" ? "−" : "·"}
                  </span>
                  <span className="w-44 shrink-0 font-semibold text-ink">{f.label}</span>
                  <span className="min-w-0 flex-1 text-body">{f.detail}</span>
                </li>
              ))}
            </ul>
            {check.demand?.factors?.length ? (
              <div className="border-t border-[#e3e6ea] bg-[#f8f9fa] px-4 py-2.5 text-[11.5px] text-muted">
                <span className="font-semibold text-[#3e454e]">Standzeit-Schätzung:</span> Grundwert {check.demand.base} Tage
                {check.demand.factors
                  .filter((f) => !f.base)
                  .map((f) => ` · ${f.label} ${f.days > 0 ? "+" : ""}${f.days}`)
                  .join("")}
                {check.demand.factors.filter((f) => f.base).map((f) => ` · ${f.label}`).join("")} = <b className="text-ink">{check.demand.days} Tage</b>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Comparables */}
        <section className="card overflow-hidden">
          <div className="ind-toolbar flex flex-wrap items-center gap-2 px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink">{market?.proxy ? "Verwandte Angebote zur Orientierung" : "Vergleichsangebote"}</h2>
            <span className="ind-count tabular-nums">{check.comps.length}</span>
            {market ? <span className="ml-auto text-[11.5px] text-muted">Marktwert {market.method}</span> : null}
          </div>
          {check.comps.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-left">Angebot</th>
                    <th className="px-3 py-2 text-right">Jahr</th>
                    <th className="px-3 py-2 text-right">km</th>
                    <th className="px-3 py-2 text-right">Preis</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eceef1]">
                  {[...check.comps]
                    .sort((a, b) => a.price - b.price)
                    .map((c, i) => (
                      <tr key={`${c.url}-${i}`} className={c.outlier ? "text-muted" : ""} title={c.outlier ? "Bei der Preisberechnung ausgelassen" : ""}>
                        <td className="max-w-0 px-3 py-2">
                          <span className="block truncate">{c.title || "Angebot"}</span>
                          <span className="text-[11px] text-muted">{[c.source, c.seller, c.origin === "archive" ? `Historie vom ${dateDE(String(c.observedAt).slice(0, 10))}` : c.origin === "research" ? "KI-Fund · ungeprüft" : "", c.outlier ? "außer Wertung" : ""].filter(Boolean).join(" · ")}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{c.year ? Math.floor(c.year) : "–"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{int(c.mileage)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {eur(c.price)}
                          {c.adjPrice != null && Math.abs(c.adjPrice - c.price) >= c.price * 0.02 ? (
                            <span className="block text-[10.5px] font-normal text-muted" title="Preis umgerechnet auf Kilometerstand und Baujahr dieses Autos">
                              ≙ {eur(c.adjPrice)} hier
                            </span>
                          ) : null}
                        </td>
                        <td className="w-8 px-2 py-2 text-right">
                          {c.url ? (
                            <a href={c.url} target="_blank" rel="noreferrer" className="text-muted hover:text-ink" title="Angebot öffnen">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-4 py-6 text-center text-[12.5px] text-muted">Keine passenden Vergleichsangebote gefunden.</p>
          )}
          {check.searches?.length ? (
            <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#eceef1] px-4 py-2 text-[11.5px] text-muted">
              <span>Direkt gesucht{check.searches[0]?.wide ? " (erweiterte Suche)" : ""}:</span>
              {check.searches.map((x) =>
                x.url ? (
                  <a key={x.source} href={x.url} target="_blank" rel="noreferrer" className="link">
                    {x.source} – {x.note && !x.count ? (/HTTP|erreichbar/.test(x.note) ? "blockiert" : x.note) : `${x.count} Treffer`}
                  </a>
                ) : (
                  <span key={x.source}>
                    {x.source} – {x.note || "–"}
                  </span>
                ),
              )}
            </p>
          ) : null}
        </section>

        {/* Risks */}
        <section className="card overflow-hidden">
          <div className="ind-toolbar px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink">Risiken &amp; Auffälligkeiten</h2>
          </div>
          <div className="space-y-4 p-4">
            {check.risks.length ? (
              <ul className="space-y-1.5">
                {check.risks.map((x) => (
                  <RiskRow key={x.text} level={x.level} text={x.text} />
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">Keine Auffälligkeiten im Inserat gefunden.</p>
            )}
            {(() => {
              // model-specific points and those with costs first – the standard checklist (same for every car) folded away
              const list = check.issues || [];
              const important = list.filter((k) => k.level !== "info" || k.costFrom || k.costTo);
              const standard = list.filter((k) => !important.includes(k));
              return (
                <>
                  {important.length ? (
                    <div>
                      <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Bekannte Schwachstellen dieses Autos</p>
                      <IssueList items={important} />
                    </div>
                  ) : null}
                  {standard.length ? (
                    <details className="group rounded-md border border-[#e3e6ea]">
                      <summary className="cursor-pointer list-none px-3 py-2 text-[12px] font-semibold text-[#3e454e] hover:bg-[#f6f7f8]">
                        Standard-Checkliste für den Termin ({standard.length})
                        <span className="ml-1 font-normal text-muted group-open:hidden">– anzeigen</span>
                      </summary>
                      <div className="border-t border-[#e3e6ea]">
                        <IssueList items={standard} flat />
                      </div>
                    </details>
                  ) : null}
                </>
              );
            })()}
            {r.knownIssues?.length ? (
              <div>
                <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Weitere Hinweise der KI-Recherche</p>
                <ul className="divide-y divide-[#eceef1] rounded-md border border-[#e3e6ea]">
                  {r.knownIssues.map((k, i) => (
                    <li key={i} className="flex items-start gap-3 px-3 py-2 text-[12.5px]">
                      <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", k.relevantNow ? "bg-amber-500" : "bg-[#c9ced5]")} title={k.relevantNow ? "bei diesem km-Stand relevant" : "aktuell weniger relevant"} />
                      <span className="flex-1">{k.issue}</span>
                      {k.costFrom || k.costTo ? <span className="shrink-0 tabular-nums text-muted">{k.costTo && k.costTo !== k.costFrom ? `${eur(k.costFrom)} – ${eur(k.costTo)}` : eur(k.costFrom || k.costTo)}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>

        {/* AI assessment */}
        <section className="card overflow-hidden">
          <div className="ind-toolbar flex items-center gap-2 px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink">Einschätzung</h2>
            {r.demand ? <span className="ml-auto text-[11.5px] text-muted">Nachfrage: <b className="text-ink">{r.demand}</b></span> : null}
          </div>
          <div className="space-y-4 p-4 text-[13px] text-body">
            {r.identified ? <p className="text-[12px] text-muted">Erkannt als: {r.identified}{r.generation ? ` · ${r.generation}` : ""}</p> : null}
            {r.summary ? <p>{r.summary}</p> : null}
            {r.demandNote ? <p className="text-[12.5px] text-muted">{r.demandNote}</p> : null}
            {r.listingNotes?.length ? <ListBlock title="Zum Inserat" items={r.listingNotes} /> : null}
            {r.questionsForSeller?.length ? <ListBlock title="Fragen an den Verkäufer" items={r.questionsForSeller} /> : null}
            {r.inspectionFocus?.length ? <ListBlock title="Beim Termin vor Ort prüfen" items={r.inspectionFocus} /> : null}
            {r.priceDrivers?.length ? <ListBlock title="Was den Preis treibt" items={r.priceDrivers} /> : null}
            {r.strengths?.length ? <ListBlock title="Pluspunkte für den Wiederverkauf" items={r.strengths} /> : null}
            {r.recalls?.length ? <ListBlock title="Bekannte Rückrufe" items={r.recalls.map((x) => (x.note ? `${x.title} – ${x.note}` : x.title))} /> : null}
            {check.sources?.length ? (
              <div>
                <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Quellen der Recherche</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                  {check.sources.map((s) => (
                    <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="link">
                      {s.title || "Quelle"}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="border-t border-[#eceef1] pt-3 text-[11px] text-muted">
              Die Schätzung kombiniert verfügbare Vergleichspreise mit den Angaben im Inserat und den kalkulierten Händlerkosten.
            </p>
          </div>
        </section>
      </div>

      {/* Side: vehicle + calculation */}
      <div className="space-y-4 lg:sticky lg:top-4">
        <section className="card overflow-hidden">
          <div className="aspect-[16/10] bg-[#eceef1]">
            {vehicle.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={vehicle.image} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-[#a3aab3]">
                <CarFront className="h-10 w-10" />
              </div>
            )}
          </div>
          <div className="space-y-2 p-4">
            <p className="text-[14px] font-semibold leading-snug text-ink">{vehicle.name || "Fahrzeug"}</p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
              <Fact k="Erstzulassung" v={vehicle.firstRegistration} />
              <Fact k="Kilometerstand" v={vehicle.mileage != null ? `${int(vehicle.mileage)} km` : ""} />
              <Fact k="Pro Jahr" v={perYear != null ? `ca. ${int(perYear)} km` : ""} />
              <Fact k="Leistung" v={vehicle.power} />
              <Fact k="Kraftstoff" v={vehicle.fuel} />
              <Fact k="Getriebe" v={vehicle.gearbox} />
              <Fact k="TÜV / HU" v={vehicle.tuevUntil} />
              <Fact k="Steuertrieb" v={details.timingDrive} />
              <Fact k="Scheckheft" v={details.serviceHistory} />
              <Fact k="Zustand" v={condition} />
              <Fact k="Verkäufer" v={details.seller} />
              <Fact k="Standort" v={details.location} />
              <Fact k="Online seit" v={dateDE(details.listedSince) || "Nicht angegeben"} />
              <Fact k="Gemerkt" v={details.savedCount == null ? "Nicht angegeben" : `${int(details.savedCount)}×`} />
              {vehicle.owners != null ? <Fact k="Vorbesitzer" v={vehicle.owners} /> : null}
            </dl>
            {details.location ? <TravelTime address={details.location} className="text-[12px]" /> : null}
            {check.url ? (
              <a href={check.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 pt-1 text-[12px]">
                <ExternalLink className="h-3.5 w-3.5" /> Inserat öffnen
              </a>
            ) : null}
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="ind-toolbar px-4 py-2.5">
            <h2 className="text-[13px] font-semibold text-ink">Kalkulation</h2>
          </div>
          <div className="space-y-3 p-4 text-[12.5px]">
            {needsRepair ? (
              <ul className="space-y-2 rounded-[4px] border border-amber-200 bg-amber-50 p-2.5">
                {calc.repairs.map(({ id, label, low, high, source }) => (
                  <li key={id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span>
                      {label}
                      {source ? <a href={source} className="link ml-1 text-[11px]" target="_blank" rel="noreferrer">Hintergrund</a> : null}
                    </span>
                    <span className="tabular-nums">{eur(low)} – {eur(high)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {calc.ok ? (
              <dl className="space-y-1 border-t border-[#e3e6ea] pt-3">
                <Row k={needsRepair ? "Verkauf nach Instandsetzung" : "Verkauf geschätzt"} v={eur(calc.sale)} />
                {calc.driver ? (
                  <>
                    <Row k="− Aufbereitung, Standzeit" v={eur(calc.costs.recon + calc.costs.standing)} />
                    <Row k={`− Fahrer (Fahrt und Ankauf, ${calc.driver.hours.toLocaleString("de-DE")} Std.)`} v={eur(calc.driver.total)} />
                  </>
                ) : (
                  <Row k="− Aufbereitung, Transport, Standzeit" v={eur(calc.costs.recon + calc.costs.transport + calc.costs.standing)} />
                )}
                {calc.includedExtras.map((item, i) => <Row key={item.id || i} k={`− ${item.item}`} v={eur(item.cost)} />)}
                {calc.costs.repair ? <Row k="− Instandsetzung geschätzt" v={eur(calc.costs.repair)} /> : null}
                <Row k="− Gewährleistungs-Rückstellung" v={eur(calc.costs.warranty)} />
                {calc.asking ? <Row k="− Einkauf (Angebotspreis)" v={eur(calc.asking)} /> : null}
                {calc.marginTax ? <Row k="− USt auf die Marge" v={eur(calc.marginTax)} /> : null}
                {calc.profit != null ? (
                  <div className="flex items-center justify-between border-t border-[#e3e6ea] pt-1.5 text-[13.5px] font-bold">
                    <dt>Ergebnis geschätzt</dt>
                    <dd className={cx("tabular-nums", calc.profit >= calc.minProfit ? "text-emerald-700" : calc.profit > 0 ? "text-amber-700" : "text-rose-700")}>{eur(calc.profit)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : <p className="text-muted">Der geschätzte Wiederverkaufserlös bleibt offen.</p>}
          </div>
        </section>

        <Outcome check={check} onUpdate={onUpdate} />
      </div>
    </div>
  );
}

/** the brain's answer to "how much may we pay?" */
function BuyLimit({ calc }) {
  const none = !(calc.buyLimit > 0);
  const over = calc.asking != null && !none && calc.asking > calc.buyLimit;
  return (
    <div className={cx("flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-5 py-3.5", none ? "border-rose-200 bg-rose-50/70" : "border-emerald-200 bg-emerald-50/70")}>
      <div>
        <p className={cx("text-[10px] font-bold uppercase tracking-[0.14em]", none ? "text-rose-700" : "text-emerald-700")}>Einkaufslimit</p>
        <p className={cx("text-[24px] font-bold leading-tight tabular-nums", none ? "text-rose-700" : "text-emerald-800")}>{none ? "Kein Ankauf" : `max. ${eur(calc.buyLimit)}`}</p>
        <p className="text-[11.5px] text-muted">für mindestens {eur(calc.minProfit)} Gewinn nach allen Kosten</p>
      </div>
      {!none ? (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[12.5px]">
          {calc.buyTarget > 0 && calc.buyTarget < calc.buyLimit ? (
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Wunschpreis</dt>
              <dd className="font-semibold tabular-nums text-ink">{eur(calc.buyTarget)}</dd>
              <dd className="text-[11px] text-muted">{eur(calc.targetProfit)} Gewinn</dd>
            </div>
          ) : null}
          {calc.buyLimitSafe < calc.buyLimit ? (
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Vorsichtig</dt>
              <dd className="font-semibold tabular-nums text-ink">{calc.buyLimitSafe > 0 ? eur(calc.buyLimitSafe) : "–"}</dd>
              <dd className="text-[11px] text-muted">bei schwachem Verkauf</dd>
            </div>
          ) : null}
          {calc.asking != null ? (
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Zum Angebot</dt>
              <dd className={cx("font-semibold tabular-nums", over ? "text-rose-700" : "text-emerald-700")}>
                {over ? `${eur(calc.asking - calc.buyLimit)} zu teuer` : "Auf Angebotspreis begrenzt"}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}

function Stat({ label, value, sub, strong, tone }) {
  return (
    <div className="border-b border-r border-[#eceef1] px-4 py-3">
      <p className="text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-muted">{label}</p>
      <p className={cx("mt-1 tabular-nums", strong ? "text-[17px] font-bold" : "text-[16px] font-semibold", tone === "good" ? "text-emerald-700" : tone === "warn" ? "text-amber-700" : tone === "bad" ? "text-rose-700" : "text-ink")}>{value}</p>
      {sub ? <p className="text-[11px] tabular-nums text-muted">{sub}</p> : null}
    </div>
  );
}

function RiskRow({ level, text }) {
  const Icon = level === "critical" ? AlertOctagon : level === "warn" ? AlertTriangle : Info;
  return (
    <li className={cx("flex items-start gap-2 text-[12.5px]", level === "critical" ? "text-rose-700" : level === "warn" ? "text-amber-800" : "text-muted")}>
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className={level === "critical" ? "font-semibold" : ""}>{text}</span>
    </li>
  );
}

function IssueList({ items, flat = false }) {
  return (
    <ul className={cx("divide-y divide-[#eceef1]", !flat && "rounded-md border border-[#e3e6ea]")}>
      {items.map((k) => (
        <li key={k.id} className="flex items-start gap-3 px-3 py-2 text-[12.5px]">
          <span
            className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", k.done ? "bg-emerald-500" : k.relevant ? (k.level === "info" ? "bg-[#8a929c]" : "bg-amber-500") : "bg-[#c9ced5]")}
            title={k.done ? "laut Inserat erledigt" : k.relevant ? "bei diesem Auto relevant" : "erst bei höherem km-Stand relevant"}
          />
          <span className="flex-1">
            {k.text}
            {k.done ? <span className="ml-1 text-[11px] font-semibold text-emerald-700">erledigt</span> : null}
            {/^https:\/\//.test(k.source || "") ? <a href={k.source} className="link ml-1 text-[11px]" target="_blank" rel="noreferrer">Quelle</a> : null}
          </span>
          {k.costFrom || k.costTo ? <span className="shrink-0 tabular-nums text-muted">{k.costTo && k.costTo !== k.costFrom ? `${eur(k.costFrom)} – ${eur(k.costTo)}` : eur(k.costFrom || k.costTo)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function ListBlock({ title, items }) {
  return (
    <div>
      <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{title}</p>
      <ul className="list-disc space-y-0.5 pl-5 text-[12.5px]">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ k, v }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-[0.06em] text-muted">{k}</dt>
      <dd className="break-words text-ink">{v === "" || v == null ? "–" : v}</dd>
    </div>
  );
}

function Row({ k, v }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{k}</dt>
      <dd className="tabular-nums text-ink">{v}</dd>
    </div>
  );
}

function NumField({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</span>
      <input className="field h-8 text-[13px]" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").replace(",", "."))} />
    </label>
  );
}

/* ------------------------------ outcome: bought / sold ------------------------------ */

function Outcome({ check, onUpdate }) {
  const p = check.purchase;
  const [buy, setBuy] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const canSave = Boolean(check._id);

  const typed = Number(String(buy).replace(/\D/g, "")) || null;
  const price = typed || p?.price || null;
  const preview = price ? calculate({ ...check, vehicle: { ...check.vehicle, adPrice: price } }) : null;

  async function send(body, key) {
    setBusy(key);
    setErr("");
    const res = await api(`/api/ankauf/check/${check._id}`, { method: "PATCH", body });
    setBusy("");
    if (!res.ok) return setErr(res.data.error || "Speichern fehlgeschlagen.");
    onUpdate(res.data.check);
    setBuy("");
  }

  return (
    <details className="card overflow-hidden">
      <summary className="ind-toolbar cursor-pointer px-4 py-2.5 text-[13px] font-semibold text-ink">
        {p?.price ? `Einkauf dokumentiert · ${eur(p.price)}` : "Einkauf dokumentieren (optional)"}
      </summary>
      <div className="space-y-3 p-4 text-[12.5px]">
        {err ? <p className="text-rose-700">{err}</p> : null}
        {!canSave ? (
          <p className="text-muted">Diese Analyse wurde nicht gespeichert – Einkauf kann nicht eingetragen werden.</p>
        ) : !p?.price ? (
          <>
            <NumField label="Einkaufspreis €" value={buy} onChange={setBuy} />
            {preview?.ok ? <p className="text-muted">Geschätztes Ergebnis bei diesem Einkaufspreis {eur(preview.profit)}</p> : null}
            <button type="button" className="btn btn-primary btn-sm w-full" disabled={!typed || busy === "bought"} onClick={() => send({ action: "bought", price: typed }, "bought")}>
              {busy === "bought" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Als gekauft speichern
            </button>
          </>
        ) : (
          <>
            <div>
              <p className="font-semibold text-ink">Gekauft für {eur(p.price)}</p>
              <p className="text-[11.5px] text-muted">
                {dateDE(p.date)}
                {p.by ? ` · ${p.by}` : ""}
                {check.vehicle?.adPrice ? ` · ${Math.round((1 - p.price / check.vehicle.adPrice) * 100)} % unter Angebotspreis` : ""}
              </p>
            </div>
            {preview?.ok ? <p className="text-muted">Geschätztes Ergebnis bei diesem Einkaufspreis {eur(preview.profit)}</p> : null}
            <button
              type="button"
              className="link text-[11.5px] text-muted"
              onClick={async () => (await confirmDialog({ title: "Einkauf zurücksetzen", message: "Den eingetragenen Einkauf für diese Analyse löschen?", confirmLabel: "Zurücksetzen", danger: true })) && send({ action: "reset" }, "reset")}
            >
              Doch nicht gekauft / zurücksetzen
            </button>
          </>
        )}
      </div>
    </details>
  );
}
