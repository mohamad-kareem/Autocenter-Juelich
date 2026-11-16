"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Brain, Loader2, Pencil, Plus, RefreshCcw, RotateCcw, Save, Trash2 } from "lucide-react";
import { ErrorNote, Modal, api, cx } from "@/app/(components)/sales/ui";
import { confirmDialog } from "@/app/(components)/ConfirmHost";
import { matchIssues, expectedCosts, demandEstimate } from "@/lib/brain";
import { DRIVER_ON_SITE_HOURS } from "@/lib/dealCheck";
import { normFuel, brandFromTitle } from "@/lib/listingParser";

const TABS = [
  { key: "settings", label: "Regeln & Zahlen" },
  { key: "issues", label: "Schwachstellen" },
  { key: "costWords", label: "Kosten-Stichwörter" },
  { key: "demand", label: "Nachfrage" },
  { key: "learned", label: "Erfahrung" },
];

const int = (n) => (n == null || Number.isNaN(Number(n)) ? "–" : new Intl.NumberFormat("de-DE").format(Math.round(n)));

const SETTINGS_INFO = [
  ["minProfit", "Mindestgewinn pro Auto (€)", "Daraus rechnet das Gehirn das Einkaufslimit."],
  ["targetProfit", "Wunschgewinn pro Auto (€)", "Daraus kommt der Wunsch-Einkaufspreis."],
  ["minProfitPct", "Günstige Autos: Mindestgewinn höchstens (% vom Verkauf)", "Bei einem 4.000-€-Auto zählt z. B. 25 % = 1.000 € statt des festen Mindestgewinns. 0 = immer fester Betrag."],
  ["targetProfitPct", "Günstige Autos: Wunschgewinn höchstens (% vom Verkauf)", ""],
  ["minProfitFloor", "Gewinnziel nie unter (€)", "Untergrenze für günstige Autos."],
  ["recon", "Aufbereitung (€)", "Standard pro Auto."],
  ["transport", "Abholung / Überführung (€)", "Bei unbekannter Fahrzeit rechnet das Gehirn mit dieser Pauschale."],
  ["driverHourly", "Fahrer: Lohn pro Stunde (€)", `Hin mit der Bahn, ${DRIVER_ON_SITE_HOURS.toLocaleString("de-DE")} Std. für den Ankauf vor Ort, zurück mit dem Auto.`],
  ["trainTimeFactor", "Bahn: Faktor zur Autofahrzeit", "1,5 = die Bahn braucht 50 % länger als das Auto."],
  ["trainExtraMin", "Bahn: Zuschlag (Minuten)", "Weg zum Bahnhof, Umsteigen, Warten."],
  ["costPerDay", "Standkosten pro Tag (€)", "Kapitalbindung, Versicherung, Stellplatz, Inserat."],
  ["baseStandDays", "Normale Standzeit (Tage)", "Grundwert, bevor die Nachfrage-Regeln greifen."],
  ["warrantyPct", "Gewährleistungs-Rückstellung (% vom Verkaufspreis)", ""],
  ["saleDiscountPct", "Nachlass beim Verkauf (%)", "So viel unter Marktpreis wird am Ende verkauft."],
  ["negotiateRangePct", "Verhandlungsspielraum (%)", "Bis so viel unter dem Angebotspreis lohnt es sich zu verhandeln."],
  ["fraudBelowMarketPct", "Betrugsverdacht ab (% unter Markt)", ""],
  ["huCost", "HU-Reserve (€)", "Bei nahendem HU-Termin laut Fahrzeugdaten."],
];

export default function GehirnClient({ isAdmin }) {
  const [brain, setBrain] = useState(null);
  const [tab, setTab] = useState("settings");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await api("/api/ankauf/brain");
      if (!alive) return;
      if (!res.ok) return setError(res.data.error || "Gehirn konnte nicht geladen werden.");
      setBrain(res.data.brain);
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function save(section, value) {
    setBusy(section);
    setError("");
    const res = await api("/api/ankauf/brain", { method: "PUT", body: { section, value } });
    setBusy("");
    if (!res.ok) return setError(res.data.error || "Speichern fehlgeschlagen.");
    setBrain(res.data.brain);
    setNotice("Gespeichert – gilt ab der nächsten Analyse.");
    setTimeout(() => setNotice(""), 2500);
  }

  async function reset(section) {
    if (!(await confirmDialog({ title: "Auf Standard zurücksetzen", message: "Eigene Änderungen in diesem Bereich gehen verloren.", confirmLabel: "Zurücksetzen", danger: true }))) return;
    setBusy(section);
    const res = await api("/api/ankauf/brain", { method: "POST", body: { action: "reset", section } });
    setBusy("");
    if (!res.ok) return setError(res.data.error || "Fehlgeschlagen.");
    setBrain(res.data.brain);
  }

  async function learn() {
    setBusy("learn");
    const res = await api("/api/ankauf/brain", { method: "POST", body: { action: "learn" } });
    setBusy("");
    if (!res.ok) return setError(res.data.error || "Lernen fehlgeschlagen.");
    setBrain(res.data.brain);
    setNotice("Aus den eigenen Daten neu gelernt.");
    setTimeout(() => setNotice(""), 2500);
  }

  return (
    <div className="mx-auto max-w-[1300px] space-y-4">
      <div className="ind-plate flex flex-wrap items-center gap-3 px-4 py-3">
        <Link href="/dashboard/ankauf-check" className="ind-icon-btn" title="Zurück zum Ankauf-Check" aria-label="Zurück">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <span className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#a3aab3] bg-gradient-to-b from-[#f6f7f8] to-[#dde1e5] text-[#3e454e]">
          <Brain className="h-4 w-4" />
        </span>
        <div className="mr-auto min-w-0">
          <h1 className="ind-title">Ankauf-Gehirn</h1>
          <p className="text-[11.5px] text-[#5d6671]">
            Das Wissen, mit dem der Ankauf-Check entscheidet – gespeichert in der Datenbank{isAdmin ? ", hier änderbar" : " (ändern nur für Administratoren)"}.
          </p>
        </div>
        <div className="ind-seg flex overflow-x-auto">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)} className={cx("ind-seg-btn ind-seg-sm", tab === t.key && "ind-seg-on")}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <ErrorNote onClose={() => setError("")}>{error}</ErrorNote> : null}
      {notice ? <p className="rounded-md bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-800 ring-1 ring-inset ring-emerald-600/20">{notice}</p> : null}

      {!brain ? (
        <div className="card flex items-center gap-2 p-6 text-[13px] text-muted">
          {!error ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {!error ? "Gehirn wird geladen …" : ""}
        </div>
      ) : tab === "settings" ? (
        <SettingsTab brain={brain} isAdmin={isAdmin} busy={busy === "settings"} onSave={(v) => save("settings", v)} onReset={() => reset("settings")} />
      ) : tab === "issues" ? (
        <IssuesTab brain={brain} isAdmin={isAdmin} busy={busy === "issues"} onSave={(v) => save("issues", v)} onReset={() => reset("issues")} />
      ) : tab === "costWords" ? (
        <CostWordsTab brain={brain} isAdmin={isAdmin} busy={busy === "costWords"} onSave={(v) => save("costWords", v)} onReset={() => reset("costWords")} />
      ) : tab === "demand" ? (
        <DemandTab brain={brain} isAdmin={isAdmin} busy={busy === "demand"} onSave={(v) => save("demand", v)} onReset={() => reset("demand")} />
      ) : (
        <LearnedTab brain={brain} busy={busy === "learn"} onLearn={learn} />
      )}
    </div>
  );
}

/* ------------------------------ shared ------------------------------ */

function Panel({ title, hint, children, actions }) {
  return (
    <section className="card overflow-hidden">
      <div className="ind-toolbar flex flex-wrap items-center gap-2 px-4 py-2.5">
        <div className="mr-auto min-w-0">
          <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
          {hint ? <p className="text-[11.5px] text-muted">{hint}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function SaveBar({ isAdmin, busy, dirty, onSave, onReset }) {
  if (!isAdmin) return null;
  return (
    <>
      <button type="button" onClick={onReset} className="btn btn-secondary btn-sm" disabled={busy}>
        <RotateCcw /> Standard
      </button>
      <button type="button" onClick={onSave} className="btn btn-primary btn-sm" disabled={busy || !dirty}>
        {busy ? <Loader2 className="animate-spin" /> : <Save />} Speichern
      </button>
    </>
  );
}

const inputCls = "field h-8 text-[13px]";

/* ------------------------------ settings ------------------------------ */

function SettingsTab({ brain, isAdmin, busy, onSave, onReset }) {
  const [v, setV] = useState(brain.settings);
  const dirty = JSON.stringify(v) !== JSON.stringify(brain.settings);
  return (
    <Panel
      title="Regeln & Zahlen"
      hint="Diese Werte fließen automatisch in jede Kalkulation ein."
      actions={<SaveBar isAdmin={isAdmin} busy={busy} dirty={dirty} onSave={() => onSave(v)} onReset={onReset} />}
    >
      <div className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {SETTINGS_INFO.map(([k, label, hint]) => (
          <label key={k} className="block">
            <span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</span>
            <input className={inputCls} inputMode="decimal" value={v[k] ?? ""} disabled={!isAdmin} onChange={(e) => setV({ ...v, [k]: e.target.value.replace(",", ".") })} />
            {hint ? <span className="mt-0.5 block text-[11px] text-muted">{hint}</span> : null}
          </label>
        ))}
        <label className="flex items-start gap-2 text-[12.5px]">
          <input type="checkbox" className="mt-0.5" checked={Boolean(v.margin25a)} disabled={!isAdmin} onChange={(e) => setV({ ...v, margin25a: e.target.checked })} />
          <span>
            Differenzbesteuerung § 25a<span className="block text-[11px] text-muted">19 % USt auf die Marge wird abgezogen.</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-[12.5px]">
          <input type="checkbox" className="mt-0.5" checked={Boolean(v.useLearned)} disabled={!isAdmin} onChange={(e) => setV({ ...v, useLearned: e.target.checked })} />
          <span>
            Erfahrung verwenden<span className="block text-[11px] text-muted">Standzeit, Nachlass, Reklamationen und Korrektur aus eigenen Verkäufen, sobald genug Daten da sind.</span>
          </span>
        </label>
      </div>
    </Panel>
  );
}

/* ------------------------------ weak points ------------------------------ */

const EMPTY_ISSUE = { id: "", brands: [], pattern: "", donePattern: "", yearFrom: "", yearTo: "", fuel: "", gearbox: "", kwMax: "", kmFrom: 0, costFrom: 0, costTo: 0, level: "warn", due: false, text: "" };
const LEVEL = { critical: "Ernst", warn: "Achtung", info: "Hinweis" };
const LEVEL_CLS = { critical: "bg-rose-50 text-rose-700 ring-rose-600/20", warn: "bg-amber-50 text-amber-800 ring-amber-600/20", info: "bg-[#eef0f2] text-[#4f5863] ring-[#c9ced5]" };

/** quick test: "Peugeot 208 1.2 PureTech 2018 95000 km" → which rules fire */
function parseTest(t) {
  const s = String(t || "");
  const year = s.match(/\b(19[89]\d|20[0-3]\d)\b/)?.[0] || "";
  const km = s.match(/(\d{1,3}(?:[.\s]\d{3})+|\d{4,6})\s*km/i)?.[1]?.replace(/\D/g, "") || "";
  const fuel = /diesel|tdi|cdi|dci|hdi|crdi|\d{3}d\b/i.test(s) ? "Diesel" : /elektro|e-tron|\bev\b/i.test(s) ? "Elektro" : /hybrid/i.test(s) ? normFuel("hybrid") : "Benzin";
  const kw = s.match(/(\d{2,3})\s*kW/i)?.[1];
  return {
    name: s,
    brand: brandFromTitle(s) || s.split(" ")[0],
    firstRegistration: year,
    mileage: km ? Number(km) : null,
    fuel,
    gearbox: /automatik|dsg|tronic|cvt|steptronic|automatic/i.test(s) ? "Automatik" : "Schaltgetriebe",
    power: kw ? `${kw} kW` : "",
  };
}

function IssuesTab({ brain, isAdmin, busy, onSave, onReset }) {
  const [list, setList] = useState(brain.issues);
  const [edit, setEdit] = useState(null); // { index, item }
  const [q, setQ] = useState("");
  const [test, setTest] = useState("");
  const dirty = JSON.stringify(list) !== JSON.stringify(brain.issues);

  const shown = list.map((x, i) => ({ x, i })).filter(({ x }) => !q || `${x.text} ${(x.brands || []).join(" ")} ${x.pattern}`.toLowerCase().includes(q.toLowerCase()));
  const testHits = useMemo(() => {
    if (!test.trim()) return null;
    const v = parseTest(test);
    return { v, hits: matchIssues(v, test, { ...brain, issues: list }) };
  }, [test, list, brain]);

  function commit() {
    if (!edit) return;
    const it = edit?.item || {};
    const clean = {
      ...it,
      id: it.id || `eigen-${Date.now()}`,
      brands: (Array.isArray(it.brands) ? it.brands : String(it.brands || "").split(","))
        .map((b) => String(b).trim())
        .filter(Boolean),
      yearFrom: it.yearFrom === "" ? undefined : Number(it.yearFrom),
      yearTo: it.yearTo === "" ? undefined : Number(it.yearTo),
      kwMax: it.kwMax === "" || it.kwMax == null ? undefined : Number(it.kwMax),
      kmFrom: Number(it.kmFrom) || 0,
      costFrom: Number(it.costFrom) || 0,
      costTo: Number(it.costTo) || 0,
    };
    const at = edit?.index;
    setList(at == null ? [...list, clean] : list.map((x, i) => (i === at ? clean : x)));
    setEdit(null);
  }

  return (
    <div className="space-y-4">
      <Panel title="Test" hint="Fahrzeug eintippen und sehen, welche Schwachstellen das Gehirn erkennt – z. B. „Peugeot 208 1.2 PureTech 2018 95.000 km“.">
        <div className="space-y-2 p-4">
          <input className="field" value={test} onChange={(e) => setTest(e.target.value)} placeholder="Marke Modell Motor Baujahr km …" />
          {testHits ? (
            <div className="text-[12.5px]">
              <p className="mb-1 text-[11.5px] text-muted">
                Erkannt: {testHits.v.brand || "?"} · {testHits.v.firstRegistration || "Jahr ?"} · {testHits.v.mileage ? `${int(testHits.v.mileage)} km` : "km ?"} · {testHits.v.fuel} · {testHits.v.gearbox}
              </p>
              {testHits.hits.length ? (
                <ul className="space-y-1">
                  {testHits.hits.map((h) => (
                    <li key={h.id} className="flex items-start gap-2">
                      <span className={cx("w-16 shrink-0 rounded-[3px] px-1.5 text-center text-[10.5px] font-semibold ring-1 ring-inset", LEVEL_CLS[h.level])}>{LEVEL[h.level]}</span>
                      <span className="flex-1">{h.text}</span>
                      <span className="shrink-0 tabular-nums text-muted">
                        {int(h.costFrom)}–{int(h.costTo)} € {h.relevant ? "" : "(km noch niedrig)"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">Keine bekannte Schwachstelle passt.</p>
              )}
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel
        title={`Prüfpunkte für den Ankauf (${list.length})`}
        hint="Die Checkliste passt sich an Fahrzeugdaten und Angaben im Inserat an."
        actions={
          <>
            <input className={cx(inputCls, "w-48")} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen …" />
            {isAdmin ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEdit({ index: null, item: { ...EMPTY_ISSUE } })}>
                <Plus /> Neu
              </button>
            ) : null}
            <SaveBar isAdmin={isAdmin} busy={busy} dirty={dirty} onSave={() => onSave(list)} onReset={onReset} />
          </>
        }
      >
        <ul className="divide-y divide-[#eceef1]">
          {shown.map(({ x, i }) => (
            <li key={x.id || i} className={cx("flex items-start gap-3 px-4 py-2.5 text-[12.5px]", x.off && "opacity-50")}>
              <span className={cx("mt-0.5 w-16 shrink-0 rounded-[3px] px-1.5 text-center text-[10.5px] font-semibold ring-1 ring-inset", LEVEL_CLS[x.level] || LEVEL_CLS.info)}>{LEVEL[x.level] || "Hinweis"}</span>
              <div className="min-w-0 flex-1">
                <p className="text-ink">{x.text}</p>
                <p className="text-[11px] text-muted">
                  {(x.brands || []).join(", ") || "alle Marken"} · {x.yearFrom || "…"}–{x.yearTo || "…"}
                  {x.fuel ? ` · ${x.fuel}` : ""}
                  {x.gearbox ? ` · ${x.gearbox}` : ""}
                  {x.kwMax ? ` · bis ${x.kwMax} kW` : ""}
                  {x.kwFrom ? ` · ${x.kwFrom}${x.kwTo && x.kwTo !== x.kwFrom ? `–${x.kwTo}` : ""} kW` : ""}
                  {x.kmFrom ? ` · ab ${int(x.kmFrom)} km` : ""}
                  {x.due ? " · wird als Kosten eingerechnet" : ""}
                  {/^https:\/\//.test(x.source || "") ? <a href={x.source} className="link ml-1" target="_blank" rel="noreferrer">Quelle</a> : null}
                </p>
              </div>
              <span className="shrink-0 tabular-nums text-muted">
                {int(x.costFrom)}–{int(x.costTo)} €
              </span>
              {isAdmin ? (
                <span className="ind-actions shrink-0">
                  <button type="button" className="ind-act" title="Bearbeiten" aria-label="Bearbeiten" onClick={() => setEdit({ index: i, item: { ...EMPTY_ISSUE, ...x, brands: (x.brands || []).join(", ") } })}>
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className={cx("ind-act", x.off && "ind-act-on")} title={x.off ? "Einschalten" : "Ausschalten"} aria-label="Ein/Aus" onClick={() => setList(list.map((y, j) => (j === i ? { ...y, off: !y.off } : y)))}>
                    {x.off ? "aus" : "an"}
                  </button>
                  <button type="button" className="ind-act ind-act-danger" title="Löschen" aria-label="Löschen" onClick={() => setList(list.filter((_, j) => j !== i))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>

      {edit ? (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit?.index == null ? "Neue Schwachstelle" : "Schwachstelle bearbeiten"}
          width="max-w-2xl"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setEdit(null)}>
                Abbrechen
              </button>
              <button type="button" className="btn btn-primary" onClick={commit} disabled={!String(edit?.item?.text || "").trim() || !String(edit?.item?.pattern || "").trim()}>
                Übernehmen
              </button>
            </>
          }
        >
          <IssueForm item={edit?.item || {}} onChange={(item) => setEdit((e) => ({ ...e, item }))} />
        </Modal>
      ) : null}
    </div>
  );
}

function F({ label, hint, children, className }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</span>
      {children}
      {hint ? <span className="mt-0.5 block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

function IssueForm({ item, onChange }) {
  const set = (k, v) => onChange({ ...item, [k]: v });
  return (
    <div className="grid grid-cols-6 gap-x-3 gap-y-2.5">
      <F label="Beschreibung" className="col-span-6">
        <textarea rows={2} className="field text-[13px]" value={item.text} onChange={(e) => set("text", e.target.value)} />
      </F>
      <F label="Marken (Komma, leer = alle)" className="col-span-6 sm:col-span-3">
        <input className={inputCls} value={item.brands} onChange={(e) => set("brands", e.target.value)} placeholder="Volkswagen, Skoda, Seat" />
      </F>
      <F label="Suchmuster (| = oder)" hint="Wird in Titel und Beschreibung gesucht" className="col-span-6 sm:col-span-3">
        <input className={cx(inputCls, "font-mono")} value={item.pattern} onChange={(e) => set("pattern", e.target.value)} placeholder="1.4 tsi|1,4 tsi" />
      </F>
      <F label="Baujahr von" className="col-span-2">
        <input className={inputCls} inputMode="numeric" value={item.yearFrom ?? ""} onChange={(e) => set("yearFrom", e.target.value.replace(/\D/g, ""))} />
      </F>
      <F label="Baujahr bis" className="col-span-2">
        <input className={inputCls} inputMode="numeric" value={item.yearTo ?? ""} onChange={(e) => set("yearTo", e.target.value.replace(/\D/g, ""))} />
      </F>
      <F label="Relevant ab km" className="col-span-2">
        <input className={inputCls} inputMode="numeric" value={item.kmFrom ?? 0} onChange={(e) => set("kmFrom", e.target.value.replace(/\D/g, ""))} />
      </F>
      <F label="Kraftstoff" className="col-span-2">
        <select className={inputCls} value={item.fuel || ""} onChange={(e) => set("fuel", e.target.value)}>
          <option value="">alle</option>
          {["Benzin", "Diesel", "Elektro", "Hybrid"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </F>
      <F label="Getriebe" className="col-span-2">
        <select className={inputCls} value={item.gearbox || ""} onChange={(e) => set("gearbox", e.target.value)}>
          <option value="">alle</option>
          <option>Schaltgetriebe</option>
          <option>Automatik</option>
        </select>
      </F>
      <F label="Nur bis kW" className="col-span-2">
        <input className={inputCls} inputMode="numeric" value={item.kwMax ?? ""} onChange={(e) => set("kwMax", e.target.value.replace(/\D/g, ""))} />
      </F>
      <F label="Kosten von €" className="col-span-2">
        <input className={inputCls} inputMode="numeric" value={item.costFrom ?? 0} onChange={(e) => set("costFrom", e.target.value.replace(/\D/g, ""))} />
      </F>
      <F label="Kosten bis €" className="col-span-2">
        <input className={inputCls} inputMode="numeric" value={item.costTo ?? 0} onChange={(e) => set("costTo", e.target.value.replace(/\D/g, ""))} />
      </F>
      <F label="Stufe" className="col-span-2">
        <select className={inputCls} value={item.level} onChange={(e) => set("level", e.target.value)}>
          <option value="info">Hinweis</option>
          <option value="warn">Achtung</option>
          <option value="critical">Ernst (kein „Kaufen“ ohne Prüfung)</option>
        </select>
      </F>
      <F label="Erledigt, wenn im Inserat steht" hint="Muster, z. B. zahnriemen (neu|gewechselt)" className="col-span-6 sm:col-span-4">
        <input className={cx(inputCls, "font-mono")} value={item.donePattern || ""} onChange={(e) => set("donePattern", e.target.value)} />
      </F>
      <label className="col-span-6 flex items-center gap-2 self-end text-[12.5px] sm:col-span-2">
        <input type="checkbox" checked={Boolean(item.due)} onChange={(e) => set("due", e.target.checked)} />
        Als Kosten einrechnen
      </label>
    </div>
  );
}

/* ------------------------------ cost words ------------------------------ */

function CostWordsTab({ brain, isAdmin, busy, onSave, onReset }) {
  const [list, setList] = useState(brain.costWords);
  const [test, setTest] = useState("");
  const dirty = JSON.stringify(list) !== JSON.stringify(brain.costWords);
  const hits = useMemo(() => (test.trim() ? expectedCosts({}, test, [], { ...brain, costWords: list }) : null), [test, list, brain]);
  const set = (i, k, v) => setList(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="space-y-4">
      <Panel title="Test" hint="Text aus einem Inserat einfügen und sehen, welche Kosten das Gehirn erkennt.">
        <div className="space-y-2 p-4">
          <textarea rows={2} className="field text-[13px]" value={test} onChange={(e) => setTest(e.target.value)} placeholder="z. B. Bremsen müssen gemacht werden, Klima kühlt nicht …" />
          {hits ? (
            hits.length ? (
              <ul className="space-y-0.5 text-[12.5px]">
                {hits.map((h) => (
                  <li key={h.id} className="flex justify-between gap-3">
                    <span>
                      {h.item} <span className="text-[11px] text-muted">{h.reason}</span>
                    </span>
                    <span className="tabular-nums">{int(h.cost)} €</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">Nichts erkannt.</p>
            )
          ) : null}
        </div>
      </Panel>
      <Panel
        title={`Kosten-Stichwörter (${list.length})`}
        hint="Steht ein Muster im Inserat, wird der Betrag als Kosten vor dem Verkauf eingerechnet."
        actions={
          <>
            {isAdmin ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setList([...list, { id: `eigen-${Date.now()}`, pattern: "", item: "", cost: 0 }])}>
                <Plus /> Neu
              </button>
            ) : null}
            <SaveBar isAdmin={isAdmin} busy={busy} dirty={dirty} onSave={() => onSave(list.filter((x) => x.pattern && x.item))} onReset={onReset} />
          </>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr>
                <th className="px-3 py-2 text-left">Posten</th>
                <th className="px-3 py-2 text-left">Suchmuster (| = oder)</th>
                <th className="w-28 px-3 py-2 text-right">Kosten €</th>
                {isAdmin ? <th className="w-10 px-2 py-2" /> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eceef1]">
              {list.map((x, i) => (
                <tr key={x.id || i}>
                  <td className="px-3 py-1.5">
                    <input className={inputCls} value={x.item} disabled={!isAdmin} onChange={(e) => set(i, "item", e.target.value)} />
                  </td>
                  <td className="px-3 py-1.5">
                    <input className={cx(inputCls, "font-mono text-[12px]")} value={x.pattern} disabled={!isAdmin} onChange={(e) => set(i, "pattern", e.target.value)} />
                  </td>
                  <td className="px-3 py-1.5">
                    <input className={cx(inputCls, "text-right")} inputMode="numeric" value={x.cost} disabled={!isAdmin} onChange={(e) => set(i, "cost", Number(e.target.value.replace(/\D/g, "")) || 0)} />
                  </td>
                  {isAdmin ? (
                    <td className="px-2 py-1.5">
                      <button type="button" className="ind-act ind-act-danger rounded-[3px] border border-[#cfd4da]" title="Löschen" aria-label="Löschen" onClick={() => setList(list.filter((_, j) => j !== i))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------ demand ------------------------------ */

const splitList = (s) =>
  String(s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function DemandTab({ brain, isAdmin, busy, onSave, onReset }) {
  const [d, setD] = useState(brain.demand);
  const [test, setTest] = useState("");
  const dirty = JSON.stringify(d) !== JSON.stringify(brain.demand);
  const est = useMemo(() => {
    if (!test.trim()) return null;
    const v = parseTest(test);
    const price = Number(test.match(/(\d{1,3}(?:\.\d{3})+|\d{4,6})\s*€/)?.[1]?.replace(/\D/g, "")) || null;
    return demandEstimate(v, test, { ...brain, demand: d }, { price });
  }, [test, d, brain]);
  const setSeg = (i, k, v) => setD({ ...d, segments: d.segments.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const num = (v) => Number(String(v).replace(/[^\d-]/g, "")) || 0;

  return (
    <div className="space-y-4">
      <Panel title="Test" hint="z. B. „Volkswagen Tiguan 2.0 TDI Automatik 2019 85.000 km 24.900 €“ – zeigt die geschätzte Standzeit.">
        <div className="space-y-2 p-4">
          <input className="field" value={test} onChange={(e) => setTest(e.target.value)} placeholder="Fahrzeug, Baujahr, km, Preis …" />
          {est ? (
            <p className="text-[12.5px]">
              Grundwert {est.base} Tage
              {est.factors.filter((f) => !f.base).map((f) => ` · ${f.label} ${f.days > 0 ? "+" : ""}${f.days}`)} ={" "}
              <b>
                {est.days} Tage → Nachfrage {est.level}
              </b>
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel
        title="Nachfrage & Standzeit"
        hint="Jede Regel verändert die erwartete Standzeit. Die Kalkulation multipliziert die Tage mit den Standkosten pro Tag."
        actions={<SaveBar isAdmin={isAdmin} busy={busy} dirty={dirty} onSave={() => onSave(d)} onReset={onReset} />}
      >
        <div className="space-y-5 p-4 text-[12.5px]">
          <div className="grid gap-4 md:grid-cols-2">
            <F label={`Gefragte Marken (${d.brands.highDays} Tage)`}>
              <textarea rows={3} className="field text-[13px]" disabled={!isAdmin} value={(d.brands.high || []).join(", ")} onChange={(e) => setD({ ...d, brands: { ...d.brands, high: splitList(e.target.value) } })} />
            </F>
            <F label={`Schwer verkäufliche Marken (+${d.brands.lowDays} Tage)`}>
              <textarea rows={3} className="field text-[13px]" disabled={!isAdmin} value={(d.brands.low || []).join(", ")} onChange={(e) => setD({ ...d, brands: { ...d.brands, low: splitList(e.target.value) } })} />
            </F>
          </div>

          <div>
            <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">Fahrzeugklassen</p>
            <table className="w-full">
              <thead>
                <tr>
                  <th className="px-2 py-1.5 text-left">Klasse</th>
                  <th className="px-2 py-1.5 text-left">Erkannt an (Muster)</th>
                  <th className="w-24 px-2 py-1.5 text-right">Tage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eceef1]">
                {d.segments.map((s, i) => (
                  <tr key={s.id || i}>
                    <td className="px-2 py-1">
                      <input className={inputCls} disabled={!isAdmin} value={s.label} onChange={(e) => setSeg(i, "label", e.target.value)} />
                    </td>
                    <td className="px-2 py-1">
                      <input className={cx(inputCls, "font-mono text-[11.5px]")} disabled={!isAdmin} value={s.pattern} onChange={(e) => setSeg(i, "pattern", e.target.value)} />
                    </td>
                    <td className="px-2 py-1">
                      <input className={cx(inputCls, "text-right")} disabled={!isAdmin} value={s.days} onChange={(e) => setSeg(i, "days", num(e.target.value))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-muted">Cabrio/Roadster: zusätzlich −10 Tage im Frühjahr/Sommer, +20 Tage im Winter.</p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">Kraftstoff</p>
              {d.fuel.map((f, i) => (
                <div key={f.id || i} className="mb-1 flex items-center gap-2">
                  <span className="flex-1">{f.label}</span>
                  <input className={cx(inputCls, "w-20 text-right")} disabled={!isAdmin} value={f.days} onChange={(e) => setD({ ...d, fuel: d.fuel.map((x, j) => (j === i ? { ...x, days: num(e.target.value) } : x)) })} />
                </div>
              ))}
            </div>
            <div>
              <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">Preisklassen</p>
              {d.price.map((b, i) => (
                <div key={i} className="mb-1 flex items-center gap-2">
                  <span className="flex-1">{b.label}</span>
                  <input className={cx(inputCls, "w-20 text-right")} disabled={!isAdmin} value={b.days} onChange={(e) => setD({ ...d, price: d.price.map((x, j) => (j === i ? { ...x, days: num(e.target.value) } : x)) })} />
                </div>
              ))}
            </div>
            <div className="space-y-1">
              <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">Alter, km, Vorbesitzer, Farbe</p>
              {[
                ["ageYearsSlow", "Älter als (Jahre)"],
                ["ageDays", "→ Tage"],
                ["kmSlow", "Mehr als (km)"],
                ["kmDays", "→ Tage"],
                ["ownersSlow", "Ab Vorbesitzern"],
                ["ownersDays", "→ Tage"],
                ["automaticBonusFromPrice", "Automatik ab Preis (€)"],
                ["automaticDays", "→ Tage"],
                ["manualSlowFromPrice", "Schaltgetriebe ab Preis (€)"],
                ["manualDays", "→ Tage"],
              ].map(([k, label]) => (
                <div key={k} className="flex items-center gap-2">
                  <span className="flex-1">{label}</span>
                  <input className={cx(inputCls, "w-24 text-right")} disabled={!isAdmin} value={d[k]} onChange={(e) => setD({ ...d, [k]: num(e.target.value) })} />
                </div>
              ))}
              <F label={`Schwierige Farben (+${d.colors.badDays} Tage)`}>
                <input className={inputCls} disabled={!isAdmin} value={(d.colors.bad || []).join(", ")} onChange={(e) => setD({ ...d, colors: { ...d.colors, bad: splitList(e.target.value) } })} />
              </F>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------ learned ------------------------------ */

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-md border border-[#e3e6ea] bg-white px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{value}</p>
      {sub ? <p className="text-[11px] text-muted">{sub}</p> : null}
    </div>
  );
}

function LearnedTab({ brain, busy, onLearn }) {
  const L = brain.learned;
  const models = Object.entries(L?.standByModel || {})
    .filter(([, v]) => v.n >= 2)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 20);
  return (
    <Panel
      title="Erfahrung aus eigenen Daten"
      hint={`Das Gehirn lernt aus Kaufverträgen, Fahrzeugakten, Ankäufen und früheren Checks – automatisch zweimal täglich.${brain.learnedAt ? ` Zuletzt: ${new Date(brain.learnedAt).toLocaleString("de-DE")}` : ""}`}
      actions={
        <button type="button" className="btn btn-secondary btn-sm" onClick={onLearn} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCcw />} Jetzt neu lernen
        </button>
      }
    >
      {!L ? (
        <p className="p-6 text-center text-[12.5px] text-muted">Noch nichts gelernt.</p>
      ) : (
        <div className="space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Verkäufe ausgewertet" value={int(L.salesCount)} sub="echte Verkaufspreise der letzten 3 Jahre – dienen als Vergleich" />
            <Stat label="Standzeit (Median)" value={L.standDays ? `${L.standDays.median} Tage` : "–"} sub={L.standDays ? `aus ${L.standDays.n} Autos · ab 5 genutzt` : "noch zu wenige Daten"} />
            <Stat label="Nachlass beim Verkauf" value={L.discount ? `${String(L.discount.median).replace(".", ",")} %` : "–"} sub={L.discount ? `aus ${L.discount.n} Verkäufen · ab 5 genutzt` : "Inseratspreis vs. Vertragspreis"} />
            <Stat label="Reklamationskosten" value={L.warranty ? `${L.warranty.pct.toFixed(1).replace(".", ",")} %` : "–"} sub={L.warranty ? `${int(L.warranty.perCar)} € pro Auto · ab 10 Autos genutzt` : "noch keine Daten"} />
            <Stat label="Rohgewinn pro Ankauf" value={L.margins ? `${int(L.margins.median)} €` : "–"} sub={L.margins ? `Verkauf − Ankauf, ${L.margins.n} Autos` : "Ankauf + Verkauf mit gleicher FIN nötig"} />
            <Stat label="Verkaufspreise im Vergleich" value={L.calibration ? `${Math.round(L.calibration.ratio * 100)} %` : "–"} sub={L.calibration ? `Verkaufspreis relativ zur Schätzung · ${L.calibration.n} Autos · ab 5 genutzt` : "Kauf und Verkauf nach einem Check mit dem aktuellen Gehirn nötig"} />
            <Stat label="Verhandlungserfolg" value={L.negotiation ? `${String(L.negotiation.median).replace(".", ",")} %` : "–"} sub={L.negotiation ? `unter Angebotspreis gekauft, ${L.negotiation.n} Autos · ab 3 genutzt` : "„Als gekauft speichern“ im Check"} />
            <Stat label="Analysen insgesamt" value={int(L.checks)} sub={L.bought ? `${L.bought} davon gekauft, ${L.boughtSold || 0} schon verkauft` : ""} />
            <Stat label="Marktbeobachtungen" value={int(L.observationCount ?? 0)} sub="Angebotspreise je Inserat und Tag, bis zu 180 Tage gespeichert" />
          </div>
          {models.length ? (
            <div>
              <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">Standzeit nach Modell (ab 3 Verkäufen fließt sie in die Schätzung ein)</p>
              <div className="grid gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2 lg:grid-cols-3">
                {models.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-[#eceef1] py-1">
                    <span className="capitalize">{k}</span>
                    <span className="tabular-nums text-muted">
                      {v.median} Tage · {v.n}×
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}
