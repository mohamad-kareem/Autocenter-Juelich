// "Ankauf-Check": market research with Gemini + Google Search (server only).
// The AI only collects facts (comparable listings, known weaknesses, cost items);
// all prices and the verdict are calculated in lib/dealCheck.js.

import { calculate, riskChecks } from "./dealCheck.js";
import { evaluateListingMarket, needsMarketRecheck } from "./dealerMarket.js";
import { sameVehicleType, vehicleIdentity } from "./vehicleIdentity.js";

const QUOTA_ERROR = "Das Google-Gemini-Kontingent ist aufgebraucht.";

const MODELS = () => [
  ...new Set([process.env.GEMINI_ANALYSIS_MODEL, "gemini-3.8-flash", "gemini-3.5-flash", "gemini-2.5-flash", process.env.GEMINI_MODEL, "gemini-3.5-flash-lite"].filter(Boolean)),
];

const fmt = (n) => (n == null || n === "" ? "unbekannt" : new Intl.NumberFormat("de-DE").format(n));

function prompt(vehicle, listingText) {
  const v = vehicle;
  return `Du bist Ankaufsexperte für einen Gebrauchtwagenhändler in Deutschland (Region Jülich/Düren/Aachen).
Recherchiere mit der Google-Suche AKTUELLE Inserate und Fakten. Erfinde nichts. Wenn du etwas nicht findest, lass es weg.

## Fahrzeug aus dem Inserat
- Titel: ${v.name || "-"}
- Marke/Modell: ${[v.brand, v.model].filter(Boolean).join(" ") || "-"}
- Erstzulassung: ${v.firstRegistration || "unbekannt"}
- Kilometerstand: ${fmt(v.mileage)} km
- Kraftstoff: ${v.fuel || "-"} · Leistung: ${v.power || "-"} · Getriebe: ${v.gearbox || "-"}
- Karosserie: ${v.bodyType || "-"} · Vorbesitzer: ${v.owners ?? "-"} · HU bis: ${v.tuevUntil || "-"}
- Angebotspreis: ${v.adPrice ? `${fmt(v.adPrice)} €` : "nicht angegeben"}
- Quelle: ${v.source || "-"} ${v.url || ""}

## Text des Inserats (gekürzt)
"""
${String(listingText || "").slice(0, 9000)}
"""

## Aufgaben
1. Suche 6–10 VERGLEICHBARE Angebote in Deutschland (mobile.de, autoscout24.de, kleinanzeigen.de):
   gleiche Marke, gleiches Modell und gleiche Generation, ähnliche Motorisierung (±15 % Leistung), gleicher Kraftstoff,
   gleiche Getriebeart, Erstzulassung ±1 Jahr, Kilometer ±30 %. Keine Unfall-, Export- oder Defektfahrzeuge.
   Nur Angebote mit echtem Preis und direktem Link zum Inserat. Gib Preis, Jahr, km, Kraftstoff, Getriebe und Leistung in kW an, wenn belegt.
2. Typische Schwachstellen genau dieses Modells/Motors (bekannte Mängel, Rückrufe) – mit grober Reparaturkostenspanne
   und ob sie bei diesem Kilometerstand relevant sind.
3. Bewerte das Inserat: Was fehlt, was ist auffällig, welche Fragen an den Verkäufer.
4. Wie gut lässt sich das Auto als Händler verkaufen (Nachfrage, Standzeit)?
5. Bekannte Rückrufe (KBA/Hersteller) für genau dieses Modell und Baujahr – nur belegte.
6. Was macht dieses Auto im Vergleich teurer oder günstiger (Ausstattung, Motor, Farbe, Historie, Garantie)?
7. Pluspunkte für den Wiederverkauf.
8. Was soll der Ankäufer beim Termin vor Ort konkret prüfen (modell- und motorspezifisch, kurz)?

## Antwort
NUR ein JSON-Objekt in einem \`\`\`json Block, ohne weiteren Text:
{
  "identified": "Marke Modell Generation Motor (so genau wie möglich)",
  "generation": "Generation/Facelift und Bauzeit, z. B. Golf VII Facelift 2017–2020",
  "comparables": [{"title": "", "price": 0, "year": 0, "mileage": 0, "fuel": "", "gearbox": "", "kw": 0, "seller": "Händler|Privat", "url": ""}],
  "knownIssues": [{"issue": "", "relevantNow": true, "costFrom": 0, "costTo": 0}],
  "listingNotes": [""],
  "questionsForSeller": [""],
  "recalls": [{"title": "", "note": ""}],
  "priceDrivers": [""],
  "strengths": [""],
  "inspectionFocus": [""],
  "demand": "hoch|mittel|niedrig",
  "demandNote": "",
  "summary": "2–4 Sätze Einschätzung für den Händler"
}`;
}

function parseJson(text) {
  const s = String(text || "");
  const block = s.match(/```json\s*([\s\S]*?)```/i)?.[1] || s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1);
  try {
    return JSON.parse(block);
  } catch {
    // trailing commas etc.
    try {
      return JSON.parse(block.replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}

async function callModel({ apiKey, model, text, timeout }) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 8000 },
    }),
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** → { ok, research, sources, model } or { ok:false, error } */
export async function researchListing(vehicle, listingText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, error: "GEMINI_API_KEY fehlt – die Marktanalyse ist nicht eingerichtet." };
  const text = prompt(vehicle, listingText);
  let last = "";
  let quota = false;
  const deadline = Date.now() + 65_000;
  for (const model of MODELS()) {
    const timeout = Math.min(40_000, deadline - Date.now());
    if (timeout <= 0) break;
    let r;
    try {
      r = await callModel({ apiKey, model, text, timeout });
    } catch (err) {
      last = err?.name === "TimeoutError" ? "Zeitüberschreitung bei der Marktanalyse." : "Marktanalyse nicht erreichbar.";
      continue;
    }
    if (!r.ok) {
      last = r.data?.error?.message || `Fehler ${r.status}`;
      if (r.status === 429 || /quota|rate limit|exceeded/i.test(last)) quota = true;
      // unknown / unavailable model → try the next one
      if ([400, 403, 404, 429, 500, 503].includes(r.status)) continue;
      break;
    }
    const cand = r.data?.candidates?.[0];
    const out = (cand?.content?.parts || []).map((p) => p.text || "").join("");
    const research = parseJson(out);
    if (!research) {
      last = "Die Antwort der Marktanalyse war unvollständig.";
      continue;
    }
    const chunks = cand?.groundingMetadata?.groundingChunks || [];
    const sources = [];
    const seen = new Set();
    for (const c of chunks) {
      const uri = c?.web?.uri;
      if (!uri || seen.has(uri)) continue;
      seen.add(uri);
      sources.push({ title: String(c.web.title || "").slice(0, 120), url: uri });
    }
    return { ok: true, research, sources: sources.slice(0, 20), model };
  }
  if (quota) {
    return {
      ok: false,
      quota: true,
      error: QUOTA_ERROR,
    };
  }
  return { ok: false, error: last || "KI-Zusatzrecherche fehlgeschlagen." };
}

/** DealCheck document → JSON for the page */
export function serializeCheck(d) {
  const vehicle = d.vehicle || {};
  const params = d.params ? { ...d.params } : null;
  if (params) {
    delete params.trainCostPerKm;
    delete params.fuelCostPerKm;
  }
  let market = d.market || null;
  let comps = d.comps || [];
  let ownSales = d.ownSales || [];
  const recheck = needsMarketRecheck(vehicle, market);
  if (recheck) {
    const identity = vehicleIdentity(vehicle);
    ownSales = ownSales.filter((row) => sameVehicleType(identity, vehicleIdentity(row)));
    ({ market, comps } = evaluateListingMarket(vehicle, comps, ownSales));
    if (params) delete params.calibration;
  }
  const isMarketRisk = (risk) => risk.text?.startsWith("Preis über ");
  // the "no FIN in the listing" note was dropped – most listings have none, it is no risk
  const savedRisks = (d.risks || []).filter((risk) => !String(risk.text || "").startsWith("Keine FIN im Inserat"));
  const savedFraudPct = savedRisks.find(isMarketRisk)?.text.match(/^Preis über (-?\d+(?:\.\d+)?) %/)?.[1];
  const updatedRisks = riskChecks(vehicle, d.description, {
    marketValue: recheck ? market : null,
    fraudPct: savedFraudPct == null ? undefined : Number(savedFraudPct),
  });
  const refreshMarketRisk = recheck || updatedRisks.some((risk) => risk.quoteRequired);
  const risks = savedRisks.filter((risk) => !refreshMarketRisk || !isMarketRisk(risk));
  for (const risk of updatedRisks) {
    if ((risk.quoteRequired || (recheck && isMarketRisk(risk))) && !risks.some(({ text }) => text === risk.text)) risks.push(risk);
  }
  // costs taken out of the knowledge again (Raucherfahrzeug) do not count in saved checks either
  const extras = (d.extras || []).filter((e) => e.id !== "smoker");
  const calc = calculate({ vehicle, market, params: params || {}, extras, risks, issues: d.issues || [], demand: d.demand, ownSales, travel: d.travel || null });
  return {
    _id: String(d._id),
    url: d.url || "",
    source: d.source || "",
    vehicle,
    description: d.description || "",
    research: d.research || {},
    comps,
    market,
    risks,
    extras,
    issues: d.issues || [],
    purchase: d.purchase || null,
    predictedSale: calc.sale ?? null,
    demand: d.demand || null,
    ownSales,
    params,
    travel: d.travel || null,
    sources: d.sources || [],
    searches: d.searches || [],
    model: d.model || "",
    aiError: d.aiError?.startsWith(QUOTA_ERROR) ? QUOTA_ERROR : d.aiError || "",
    verdict: calc.verdict,
    profit: calc.profit ?? null,
    createdBy: d.createdBy || "",
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : "",
  };
}
